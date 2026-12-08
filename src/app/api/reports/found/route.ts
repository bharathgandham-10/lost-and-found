import { NextResponse, type NextRequest } from "next/server";
import {
  analyzeReportWithAgents,
  matchReportWithCandidatesInFirestore,
} from "@/lib/server/ai/pipeline";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  computeReportDedupeKey,
  nowTimestamp,
  sanitizeReportForViewer,
  toTimestamp,
} from "@/lib/server/security";
import { createFoundReportSchema } from "@/lib/server/validation";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `ai:report:${user.uid}`,
      maxRequests: 15,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = createFoundReportSchema.parse(body);

    const db = getAdminDb();
    const dedupeKey = computeReportDedupeKey({
      reporterId: user.uid,
      type: "found",
      title: parsed.title,
      category: parsed.category,
      eventTimestamp: parsed.eventTimestamp,
      locationLabel: parsed.location.label,
    });

    const duplicateSnap = await db
      .collection("foundReports")
      .where("reporterId", "==", user.uid)
      .where("dedupeKey", "==", dedupeKey)
      .limit(1)
      .get();

    if (!duplicateSnap.empty) {
      throw new ApiError(
        409,
        "DUPLICATE_SUBMISSION",
        "An identical found-item report was already submitted for this location and time."
      );
    }

    const { aiAnalysis, images } = await analyzeReportWithAgents({
      title: parsed.title,
      description: parsed.description,
      category: parsed.category,
      color: parsed.color,
      brand: parsed.brand,
      privateDetails: parsed.hiddenVerificationTrait,
      imageUrls: parsed.imageUrls,
    });

    const docRef = db.collection("foundReports").doc();
    const now = nowTimestamp();
    const descEx = aiAnalysis.descriptionExtraction;

    const reportDoc = {
      id: docRef.id,
      type: "found",
      reporterId: user.uid,
      reporterName: user.displayName,
      reporterEmail: user.email,
      status: "open",
      title: descEx.normalizedTitle || parsed.title,
      category: parsed.category,
      description: descEx.normalizedDescription || parsed.description,
      color: descEx.colors.join(", ") || parsed.color,
      brand: descEx.brand ?? (parsed.brand || null),
      attributes: {
        colors: descEx.colors,
        brand: descEx.brand ?? undefined,
        material: descEx.material ?? undefined,
        distinguishingFeatures: ["Hidden verification traits stored securely"],
        aiConfidence: aiAnalysis.imageIntelligence?.qualityScore ?? undefined,
        extractedKeywords: descEx.searchKeywords,
      },
      aiAnalysis: {
        ...aiAnalysis,
        descriptionExtraction: {
          ...descEx,
          // Keep private hidden traits out of general attributes summary
          distinctiveCharacteristics: descEx.distinctiveCharacteristics,
        },
      },
      imageUrls: parsed.imageUrls,
      location: parsed.location,
      eventTimestamp: toTimestamp(parsed.eventTimestamp),
      custodyType: parsed.custodyType,
      venueName: parsed.venueName ?? null,
      hiddenVerificationTrait: parsed.hiddenVerificationTrait,
      dedupeKey,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(reportDoc);

    const matches = await matchReportWithCandidatesInFirestore({
      reportId: docRef.id,
      reportType: "found",
      reportData: reportDoc,
      reportImages: images,
    });

    const finalSnap = await docRef.get();
    const finalData = finalSnap.data() as Record<string, unknown>;

    return NextResponse.json(
      {
        report: sanitizeReportForViewer(
          finalData,
          "found",
          user.uid,
          user.role
        ),
        matches,
        matchedIds: matches.map((m) => `${m.lostReportId}_${m.foundReportId}`),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
