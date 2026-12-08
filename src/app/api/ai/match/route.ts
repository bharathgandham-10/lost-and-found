import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runMatchingAgent } from "@/lib/server/ai/matching-agent";
import {
  matchReportWithCandidatesInFirestore,
  resolveImagePayloads,
} from "@/lib/server/ai/pipeline";
import type { ReportAiAnalysis } from "@/lib/server/ai/types";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import type { GeoLocation, ItemCategory } from "@/types";

const matchRequestSchema = z.object({
  reportId: z.string().trim().min(1).max(120).optional(),
  reportType: z.enum(["lost", "found"]).optional(),
  lostReportId: z.string().trim().min(1).max(120).optional(),
  foundReportId: z.string().trim().min(1).max(120).optional(),
  persist: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `ai:match:${user.uid}`,
      maxRequests: 20,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = matchRequestSchema.parse(body);
    const db = getAdminDb();

    // Pairwise match evaluation between a specific lostReportId and foundReportId
    if (parsed.lostReportId && parsed.foundReportId) {
      const [lostSnap, foundSnap] = await Promise.all([
        db.collection("lostReports").doc(parsed.lostReportId).get(),
        db.collection("foundReports").doc(parsed.foundReportId).get(),
      ]);

      if (!lostSnap.exists || !foundSnap.exists) {
        throw new ApiError(
          404,
          "REPORTS_NOT_FOUND",
          "Both lostReportId and foundReportId must exist."
        );
      }

      const lostData = lostSnap.data() as Record<string, unknown>;
      const foundData = foundSnap.data() as Record<string, unknown>;

      if (
        lostData.reporterId !== user.uid &&
        foundData.reporterId !== user.uid &&
        !isStaffRole(user.role)
      ) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "You are not authorized to run matching on these reports."
        );
      }

      const [lostImages, foundImages] = await Promise.all([
        resolveImagePayloads(
          Array.isArray(lostData.imageUrls)
            ? (lostData.imageUrls as string[])
            : []
        ),
        resolveImagePayloads(
          Array.isArray(foundData.imageUrls)
            ? (foundData.imageUrls as string[])
            : []
        ),
      ]);

      const buildComp = (
        d: Record<string, unknown>,
        t: "lost" | "found",
        imgs: Awaited<ReturnType<typeof resolveImagePayloads>>
      ) => {
        const ai = d.aiAnalysis as Partial<ReportAiAnalysis> | undefined;
        const attrs = (d.attributes ?? {}) as {
          colors?: string[];
          brand?: string;
        };
        return {
          id: String(d.id),
          type: t,
          title:
            ai?.descriptionExtraction?.normalizedTitle ?? String(d.title ?? ""),
          category: (d.category as ItemCategory) ?? "other",
          description:
            ai?.descriptionExtraction?.normalizedDescription ??
            String(d.description ?? ""),
          colors: ai?.descriptionExtraction?.colors ?? attrs.colors ?? [],
          brand:
            ai?.descriptionExtraction?.brand ??
            attrs.brand ??
            (d.brand ? String(d.brand) : null),
          model:
            ai?.descriptionExtraction?.model ??
            ai?.imageIntelligence?.model ??
            null,
          distinctiveCharacteristics:
            ai?.descriptionExtraction?.distinctiveCharacteristics ?? [],
          location: d.location as GeoLocation,
          eventTimestamp: timestampToIso(d.eventTimestamp),
          imageIntelligence: ai?.imageIntelligence ?? null,
          descriptionExtraction: ai?.descriptionExtraction ?? null,
          images: imgs,
        };
      };

      const result = await runMatchingAgent(
        buildComp(lostData, "lost", lostImages),
        buildComp(foundData, "found", foundImages)
      );

      if (
        parsed.persist &&
        result.recommendedNextAction !== "dismiss_incompatible" &&
        result.confidenceScore >= 55
      ) {
        const matchId = `${result.lostReportId}_${result.foundReportId}`;
        const now = nowTimestamp();
        await db
          .collection("matches")
          .doc(matchId)
          .set(
            {
              id: matchId,
              lostReportId: result.lostReportId,
              foundReportId: result.foundReportId,
              lostUserId: lostData.reporterId,
              foundUserId: foundData.reporterId,
              score: result.confidenceScore,
              confidenceScore: result.confidenceScore,
              isHeuristicScoreOnly: true,
              confidenceDisclaimer: result.confidenceDisclaimer,
              scoreBreakdown: result.scoreBreakdown,
              matchingAttributes: result.matchingAttributes,
              conflictingAttributes: result.conflictingAttributes,
              explanation: result.explanation,
              rationale: [
                result.explanation,
                ...result.matchingAttributes.slice(0, 3),
              ],
              recommendedNextAction: result.recommendedNextAction,
              analyzedByModel: result.analyzedByModel,
              status:
                result.recommendedNextAction === "staff_manual_review"
                  ? "needs_staff_review"
                  : "suggested",
              isDemo: Boolean(lostData.isDemo || foundData.isDemo),
              updatedAt: now,
              createdAt: now,
            },
            { merge: true }
          );
      }

      return NextResponse.json({ match: result });
    }

    // Batch match evaluation for a single report
    if (!parsed.reportId || !parsed.reportType) {
      throw new ApiError(
        400,
        "MISSING_PARAMETERS",
        "Provide (lostReportId + foundReportId) or (reportId + reportType)."
      );
    }

    const col = parsed.reportType === "lost" ? "lostReports" : "foundReports";
    const snap = await db.collection(col).doc(parsed.reportId).get();
    if (!snap.exists) {
      throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
    }

    const reportData = snap.data() as Record<string, unknown>;
    if (reportData.reporterId !== user.uid && !isStaffRole(user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You are not authorized to run matching for this report."
      );
    }

    const reportImages = await resolveImagePayloads(
      Array.isArray(reportData.imageUrls)
        ? (reportData.imageUrls as string[])
        : []
    );

    const matches = await matchReportWithCandidatesInFirestore({
      reportId: parsed.reportId,
      reportType: parsed.reportType,
      reportData,
      reportImages,
    });

    return NextResponse.json({ matches, count: matches.length });
  } catch (error) {
    return handleApiError(error);
  }
}
