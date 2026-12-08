import "server-only";

import {
  runDescriptionExtractionAgent,
} from "@/lib/server/ai/description-extraction";
import { defaultGeminiGateway, type GeminiGateway } from "@/lib/server/ai/gemini-client";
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
import { extractServerKeywords } from "@/lib/server/matching";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import type { GeoLocation, ItemCategory } from "@/types";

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
      storagePath = decodeURIComponent(encoded);
    } else if (rawUrl.startsWith("uploads/")) {
      storagePath = rawUrl;
    }

    if (storagePath) {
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

  return {
    images,
    aiAnalysis: {
      imageIntelligence,
      descriptionExtraction,
      analyzedAt: new Date().toISOString(),
      model: gateway.isConfigured() ? gateway.getModelName() : "fallback",
      status: imageFailed || usedFallback ? "partial_fallback" : "completed",
    },
  };
}

function toComparableReport(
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

    // Exclude incompatible or very weak matches from polluting active match list
    if (
      matchResult.recommendedNextAction === "dismiss_incompatible" ||
      matchResult.confidenceScore < 55
    ) {
      continue;
    }

    const matchId = `${matchResult.lostReportId}_${matchResult.foundReportId}`;
    const matchRef = db.collection("matches").doc(matchId);
    if ((await matchRef.get()).exists) {
      continue;
    }

    const hiddenTrait = String(foundDoc.hiddenVerificationTrait ?? "").trim();
    const expectedKeywords = extractServerKeywords(
      `${hiddenTrait} ${foundComparable.brand ?? ""} ${foundComparable.colors.join(" ")}`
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
      rationale: [matchResult.explanation, ...matchResult.matchingAttributes.slice(0, 3)],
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
