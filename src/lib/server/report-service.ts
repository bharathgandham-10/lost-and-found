import "server-only";

import { DetectiveOrchestrator } from "@/lib/server/ai/orchestrator";
import type { AuthenticatedUser } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  computeReportDedupeKey,
  nowTimestamp,
  sanitizeReportForViewer,
  toTimestamp,
} from "@/lib/server/security";
import type { GeoLocation, ItemCategory } from "@/types";

export interface ReportCreationPayload {
  type: "lost" | "found";
  title: string;
  category: ItemCategory;
  description: string;
  color: string;
  brand?: string;
  location: GeoLocation;
  eventTimestamp: string;
  imageUrls: string[];
  additionalIdentifyingInfo?: string;
  custodyType?: "finder_held" | "venue_desk";
  venueName?: string;
  hiddenVerificationTrait?: string;
}

export async function createReportAndOrchestrate(
  user: AuthenticatedUser,
  payload: ReportCreationPayload
) {
  enforceRateLimit({
    key: `ai:report:${user.uid}`,
    maxRequests: 15,
    windowMs: 60_000,
  });

  const db = getAdminDb();
  const collectionName =
    payload.type === "lost" ? "lostReports" : "foundReports";

  const dedupeKey = computeReportDedupeKey({
    reporterId: user.uid,
    type: payload.type,
    title: payload.title,
    category: payload.category,
    eventTimestamp: payload.eventTimestamp,
    locationLabel: payload.location.label,
  });

  const duplicateSnap = await db
    .collection(collectionName)
    .where("reporterId", "==", user.uid)
    .where("dedupeKey", "==", dedupeKey)
    .limit(1)
    .get();

  if (!duplicateSnap.empty) {
    throw new ApiError(
      409,
      "DUPLICATE_SUBMISSION",
      `An identical ${payload.type}-item report was already submitted for this location and time.`
    );
  }

  const docRef = db.collection(collectionName).doc();
  const now = nowTimestamp();
  const colors = payload.color
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  const baseDoc: Record<string, unknown> = {
    id: docRef.id,
    type: payload.type,
    reporterId: user.uid,
    reporterName: user.displayName,
    reporterEmail: user.email,
    status: "open",
    title: payload.title,
    category: payload.category,
    description: payload.description,
    color: payload.color,
    brand: payload.brand || null,
    attributes: {
      colors,
      brand: payload.brand || undefined,
      distinguishingFeatures:
        payload.type === "lost"
          ? payload.additionalIdentifyingInfo
            ? [payload.additionalIdentifyingInfo]
            : []
          : ["Hidden verification traits stored securely"],
      extractedKeywords: [],
    },
    imageUrls: payload.imageUrls,
    location: payload.location,
    eventTimestamp: toTimestamp(payload.eventTimestamp),
    dedupeKey,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };

  if (payload.type === "lost") {
    baseDoc.additionalIdentifyingInfo = payload.additionalIdentifyingInfo ?? "";
  } else {
    baseDoc.custodyType = payload.custodyType;
    baseDoc.venueName = payload.venueName ?? null;
    baseDoc.hiddenVerificationTrait = payload.hiddenVerificationTrait ?? "";
  }

  await docRef.set(baseDoc);

  const orchestration = await DetectiveOrchestrator.orchestrateReportSubmission({
    reportId: docRef.id,
    reportType: payload.type,
    actorUid: user.uid,
    isDemo: false,
  });

  const finalSnap = await docRef.get();
  const finalData = finalSnap.data() as Record<string, unknown>;

  return {
    report: sanitizeReportForViewer(
      finalData,
      payload.type,
      user.uid,
      user.role
    ),
    workflowId: orchestration.workflowId,
    workflowState: orchestration.state,
    aiAnalysis:
      payload.type === "lost" ? orchestration.aiAnalysis : undefined,
    matches: orchestration.rankedMatches,
    matchedIds: orchestration.rankedMatches.map(
      (m) => `${m.lostReportId}_${m.foundReportId}`
    ),
  };
}
