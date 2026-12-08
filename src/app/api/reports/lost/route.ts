import { NextResponse, type NextRequest } from "next/server";
import { DetectiveOrchestrator } from "@/lib/server/ai/orchestrator";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  computeReportDedupeKey,
  nowTimestamp,
  sanitizeReportForViewer,
  toTimestamp,
} from "@/lib/server/security";
import { createLostReportSchema } from "@/lib/server/validation";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `ai:report:${user.uid}`,
      maxRequests: 15,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = createLostReportSchema.parse(body);

    const db = getAdminDb();
    const dedupeKey = computeReportDedupeKey({
      reporterId: user.uid,
      type: "lost",
      title: parsed.title,
      category: parsed.category,
      eventTimestamp: parsed.eventTimestamp,
      locationLabel: parsed.location.label,
    });

    const duplicateSnap = await db
      .collection("lostReports")
      .where("reporterId", "==", user.uid)
      .where("dedupeKey", "==", dedupeKey)
      .limit(1)
      .get();

    if (!duplicateSnap.empty) {
      throw new ApiError(
        409,
        "DUPLICATE_SUBMISSION",
        "An identical lost-item report was already submitted for this location and time."
      );
    }

    const docRef = db.collection("lostReports").doc();
    const now = nowTimestamp();
    const colors = parsed.color
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    await docRef.set({
      id: docRef.id,
      type: "lost",
      reporterId: user.uid,
      reporterName: user.displayName,
      reporterEmail: user.email,
      status: "open",
      title: parsed.title,
      category: parsed.category,
      description: parsed.description,
      color: parsed.color,
      brand: parsed.brand || null,
      attributes: {
        colors,
        brand: parsed.brand || undefined,
        distinguishingFeatures: parsed.additionalIdentifyingInfo
          ? [parsed.additionalIdentifyingInfo]
          : [],
        extractedKeywords: [],
      },
      imageUrls: parsed.imageUrls,
      location: parsed.location,
      eventTimestamp: toTimestamp(parsed.eventTimestamp),
      additionalIdentifyingInfo: parsed.additionalIdentifyingInfo,
      dedupeKey,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    const orchestration =
      await DetectiveOrchestrator.orchestrateReportSubmission({
        reportId: docRef.id,
        reportType: "lost",
        actorUid: user.uid,
        isDemo: false,
      });

    const finalSnap = await docRef.get();
    const finalData = finalSnap.data() as Record<string, unknown>;

    return NextResponse.json(
      {
        report: sanitizeReportForViewer(finalData, "lost", user.uid, user.role),
        workflowId: orchestration.workflowId,
        workflowState: orchestration.state,
        aiAnalysis: orchestration.aiAnalysis,
        matches: orchestration.rankedMatches,
        matchedIds: orchestration.rankedMatches.map(
          (m) => `${m.lostReportId}_${m.foundReportId}`
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
