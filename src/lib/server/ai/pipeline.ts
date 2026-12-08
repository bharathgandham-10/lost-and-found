import "server-only";

import { hashCacheKey, TtlCache } from "@/lib/server/ai/cache";
import { runDescriptionExtractionAgent } from "@/lib/server/ai/description-extraction";
import {
  defaultGeminiGateway,
  type GeminiGateway,
} from "@/lib/server/ai/gemini-client";
import {
  type ImagePayload,
  parseDataUrlImage,
  runImageIntelligenceAgent,
} from "@/lib/server/ai/image-intelligence";
import {
  type ComparableReport,
  runMatchingAgent,
} from "@/lib/server/ai/matching-agent";
import type {
  ReportAiAnalysis,
  WeightedMatchResult,
} from "@/lib/server/ai/types";
import { getAdminDb, getAdminStorage } from "@/lib/server/firebase-admin";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import { extractKeywords } from "@/lib/text";
import type { GeoLocation, ItemCategory } from "@/types";

const SAFE_STORAGE_PATH_RE =
  /^uploads\/(lost|found)\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/;

const analysisCache = new TtlCache<ReportAiAnalysis>({
  maxEntries: 200,
  defaultTtlMs: 15 * 60_000,
});

export function clearAiAnalysisCache() {
  analysisCache.clear();
}

export async function resolveImagePayloads(
  imageUrls: string[]
): Promise<ImagePayload[]> {
  const payloads: ImagePayload[] = [];

  for (const rawUrl of imageUrls.slice(0, 3)) {
    const inline = parseDataUrlImage(rawUrl);
    if (inline) {
      payloads.push(inline);
      continue;
    }

    let storagePath: string | null = null;
    if (rawUrl.startsWith("/api/uploads/file?path=")) {
      const encoded = rawUrl.split("path=")[1] ?? "";
      try {
        storagePath = decodeURIComponent(encoded);
      } catch {
        storagePath = null;
      }
    } else if (rawUrl.startsWith("uploads/")) {
      storagePath = rawUrl;
    }

    if (
      storagePath &&
      !storagePath.includes("..") &&
      SAFE_STORAGE_PATH_RE.test(storagePath)
    ) {
      try {
        const file = getAdminStorage().bucket().file(storagePath);
        const [exists] = await file.exists();
        if (exists) {
          const [meta] = await file.getMetadata();
          const mimeType = meta.contentType ?? "image/jpeg";
          if (
            mimeType === "image/jpeg" ||
            mimeType === "image/png" ||
            mimeType === "image/webp"
          ) {
            const [buf] = await file.download();
            payloads.push({
              mimeType,
              base64Data: buf.toString("base64"),
            });
          }
        }
      } catch {
        // Ignore unavailable storage image; do not invent attributes
      }
    }
  }

  return payloads;
}

export async function analyzeReportWithAgents(
  params: {
    title: string;
    description: string;
    category: ItemCategory;
    color?: string;
    brand?: string;
    privateDetails?: string;
    imageUrls: string[];
  },
  gateway: GeminiGateway = defaultGeminiGateway
): Promise<{ aiAnalysis: ReportAiAnalysis; images: ImagePayload[] }> {
  const images = await resolveImagePayloads(params.imageUrls);

  // Avoid redundant Gemini calls for identical content + image hashes
  const cacheKey = hashCacheKey({
    model: gateway.isConfigured() ? gateway.getModelName() : "fallback",
    title: params.title.trim().toLowerCase(),
    description: params.description.trim().toLowerCase(),
    category: params.category,
    color: params.color?.trim().toLowerCase() ?? "",
    brand: params.brand?.trim().toLowerCase() ?? "",
    privateDetails: params.privateDetails?.trim().toLowerCase() ?? "",
    imageHashes: images.map((i) => hashCacheKey(i.base64Data.slice(0, 512))),
  });

  const cached = analysisCache.get(cacheKey);
  if (cached) {
    return { aiAnalysis: cached, images };
  }

  let imageIntelligence = null;
  let imageFailed = false;
  if (images.length > 0) {
    try {
      imageIntelligence = await runImageIntelligenceAgent(
        {
          images,
          contextHint: `${params.category} — ${params.title}`,
        },
        gateway
      );
    } catch {
      imageFailed = true;
    }
  }

  const { output: descriptionExtraction, usedFallback } =
    await runDescriptionExtractionAgent(
      {
        title: params.title,
        description: params.description,
        category: params.category,
        color: params.color,
        brand: params.brand,
        privateDetails: params.privateDetails,
        imageIntelligence,
      },
      gateway
    );

  const aiAnalysis: ReportAiAnalysis = {
    imageIntelligence,
    descriptionExtraction,
    analyzedAt: new Date().toISOString(),
    model: gateway.isConfigured() ? gateway.getModelName() : "fallback",
    status: imageFailed || usedFallback ? "partial_fallback" : "completed",
  };

  if (aiAnalysis.status === "completed") {
    analysisCache.set(cacheKey, aiAnalysis);
  }

  return { aiAnalysis, images };
}

export function toComparableReport(
  doc: Record<string, unknown>,
  type: "lost" | "found",
  images?: ImagePayload[]
): ComparableReport {
  const ai = doc.aiAnalysis as Partial<ReportAiAnalysis> | undefined;
  const descEx = ai?.descriptionExtraction;
  const imgInt = ai?.imageIntelligence ?? null;
  const attrs = (doc.attributes ?? {}) as {
    colors?: string[];
    brand?: string;
    distinguishingFeatures?: string[];
  };

  const privateField =
    type === "lost"
      ? String(doc.additionalIdentifyingInfo ?? "")
      : String(doc.hiddenVerificationTrait ?? "");

  return {
    id: String(doc.id),
    type,
    title: descEx?.normalizedTitle ?? String(doc.title ?? ""),
    category: (doc.category as ItemCategory) ?? "other",
    description: descEx?.normalizedDescription ?? String(doc.description ?? ""),
    colors:
      descEx?.colors && descEx.colors.length > 0
        ? descEx.colors
        : attrs.colors ?? [],
    brand: descEx?.brand ?? attrs.brand ?? (doc.brand ? String(doc.brand) : null),
    model: descEx?.model ?? imgInt?.model ?? null,
    distinctiveCharacteristics: Array.from(
      new Set([
        ...(descEx?.distinctiveCharacteristics ?? []),
        ...(imgInt?.distinctiveVisualFeatures ?? []),
        ...(privateField.trim() ? [privateField.trim()] : []),
      ])
    ),
    location: doc.location as GeoLocation,
    eventTimestamp: timestampToIso(doc.eventTimestamp),
    imageIntelligence: imgInt,
    descriptionExtraction: descEx ?? null,
    images,
  };
}

export async function matchReportWithCandidatesInFirestore(
  params: {
    reportId: string;
    reportType: "lost" | "found";
    reportData: Record<string, unknown>;
    reportImages?: ImagePayload[];
  },
  gateway: GeminiGateway = defaultGeminiGateway
): Promise<WeightedMatchResult[]> {
  const db = getAdminDb();
  const oppositeCollection =
    params.reportType === "lost" ? "foundReports" : "lostReports";

  const snap = await db
    .collection(oppositeCollection)
    .where("status", "in", ["open", "matched"])
    .where("category", "==", params.reportData.category as ItemCategory)
    .limit(20)
    .get();

  const persistedMatches: WeightedMatchResult[] = [];
  const now = nowTimestamp();

  for (const candidateDoc of snap.docs) {
    const candidateData = candidateDoc.data() as Record<string, unknown>;
    if (Boolean(candidateData.isDemo) !== Boolean(params.reportData.isDemo)) {
      continue;
    }
    if (candidateData.reporterId === params.reportData.reporterId) {
      continue;
    }

    const lostDoc =
      params.reportType === "lost" ? params.reportData : candidateData;
    const foundDoc =
      params.reportType === "found" ? params.reportData : candidateData;

    const matchId = `${String(lostDoc.id)}_${String(foundDoc.id)}`;
    const matchRef = db.collection("matches").doc(matchId);
    if ((await matchRef.get()).exists) {
      continue;
    }

    const candidateUrls = Array.isArray(candidateData.imageUrls)
      ? (candidateData.imageUrls as string[])
      : [];
    const candidateImages = await resolveImagePayloads(candidateUrls);

    const lostComparable = toComparableReport(
      lostDoc,
      "lost",
      params.reportType === "lost" ? params.reportImages : candidateImages
    );
    const foundComparable = toComparableReport(
      foundDoc,
      "found",
      params.reportType === "found" ? params.reportImages : candidateImages
    );

    const matchResult = await runMatchingAgent(
      lostComparable,
      foundComparable,
      gateway
    );

    if (
      matchResult.recommendedNextAction === "dismiss_incompatible" ||
      matchResult.confidenceScore < 55
    ) {
      continue;
    }

    const hiddenTrait = String(foundDoc.hiddenVerificationTrait ?? "").trim();
    const expectedKeywords = extractKeywords(
      `${hiddenTrait} ${foundComparable.brand ?? ""} ${foundComparable.colors.join(" ")}`,
      { minLength: 3, limit: 15 }
    );

    const initialStatus =
      matchResult.recommendedNextAction === "staff_manual_review"
        ? "needs_staff_review"
        : "suggested";

    const batch = db.batch();
    batch.set(matchRef, {
      id: matchId,
      lostReportId: matchResult.lostReportId,
      foundReportId: matchResult.foundReportId,
      lostUserId: lostDoc.reporterId,
      foundUserId: foundDoc.reporterId,
      score: matchResult.confidenceScore,
      confidenceScore: matchResult.confidenceScore,
      isHeuristicScoreOnly: true,
      confidenceDisclaimer: matchResult.confidenceDisclaimer,
      scoreBreakdown: matchResult.scoreBreakdown,
      matchingAttributes: matchResult.matchingAttributes,
      conflictingAttributes: matchResult.conflictingAttributes,
      explanation: matchResult.explanation,
      rationale: [
        matchResult.explanation,
        ...matchResult.matchingAttributes.slice(0, 3),
      ],
      recommendedNextAction: matchResult.recommendedNextAction,
      analyzedByModel: matchResult.analyzedByModel,
      status: initialStatus,
      isDemo: Boolean(params.reportData.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    batch.set(db.collection("verificationChallenges").doc(matchId), {
      id: matchId,
      matchId,
      lostReportId: matchResult.lostReportId,
      foundReportId: matchResult.foundReportId,
      lostUserId: lostDoc.reporterId,
      foundUserId: foundDoc.reporterId,
      questions: [
        {
          id: "q-1",
          prompt:
            "Describe a unique sticker, engraving, inner contents, or hidden identifying detail on this item.",
          hint: "Mention specific markings or contents not shown publicly.",
        },
        {
          id: "q-2",
          prompt:
            "Confirm the color, brand/model (if applicable), and campus building where it was last seen.",
          hint: "Include building name and colorway.",
        },
      ],
      expectedKeywords:
        expectedKeywords.length > 0 ? expectedKeywords : ["campus"],
      submittedAnswers: {},
      attemptCount: 0,
      maxAttempts: 2,
      decision: "pending",
      confidence: 0,
      isDemo: Boolean(params.reportData.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    const notifRef = db.collection("notifications").doc();
    batch.set(notifRef, {
      id: notifRef.id,
      userId: lostDoc.reporterId,
      type: "match_found",
      title: `${matchResult.confidenceScore}% AI Match Candidate for ${String(
        lostDoc.title
      )}`,
      body: matchResult.explanation,
      linkUrl: `/matches?match=${matchId}`,
      matchId,
      read: false,
      isDemo: Boolean(params.reportData.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    batch.update(db.collection("lostReports").doc(matchResult.lostReportId), {
      status: "matched",
      updatedAt: now,
    });
    batch.update(db.collection("foundReports").doc(matchResult.foundReportId), {
      status: "matched",
      updatedAt: now,
    });

    await batch.commit();
    persistedMatches.push(matchResult);
  }

  return persistedMatches;
}
