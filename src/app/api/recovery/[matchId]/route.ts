import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { DetectiveOrchestrator } from "@/lib/server/ai/orchestrator";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { timestampToIso } from "@/lib/server/security";
import { scheduleRecoverySchema } from "@/lib/server/validation";

const confirmRecoveryBodySchema = z.object({
  handoffCode: z.string().trim().min(4).max(20).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { matchId } = await context.params;

    const snap = await getAdminDb()
      .collection("recoveryRecords")
      .doc(matchId)
      .get();

    if (!snap.exists) {
      throw new ApiError(
        404,
        "RECOVERY_NOT_FOUND",
        "Recovery record not found."
      );
    }

    const rec = snap.data() as Record<string, unknown>;
    const isParticipant =
      rec.lostUserId === user.uid || rec.foundUserId === user.uid;

    if (!isParticipant && !isStaffRole(user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You are not authorized to view this recovery record."
      );
    }

    // Never expose contact info or plaintext handoffCodeHash
    return NextResponse.json({
      recovery: {
        id: rec.id,
        matchId: rec.matchId,
        lostReportId: rec.lostReportId,
        foundReportId: rec.foundReportId,
        handoffMode: rec.handoffMode,
        meetingLocation: rec.meetingLocation,
        scheduledWindowLabel: rec.scheduledWindowLabel ?? null,
        handoffCodeMasked: rec.handoffCodeMasked ?? null,
        lostPartyConfirmed: Boolean(rec.lostPartyConfirmed),
        foundPartyConfirmed: Boolean(rec.foundPartyConfirmed),
        status: rec.status,
        completedAt: rec.completedAt ? timestampToIso(rec.completedAt) : null,
        createdAt: timestampToIso(rec.createdAt),
        updatedAt: timestampToIso(rec.updatedAt),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { matchId } = await context.params;
    const body = await req.json();
    const parsed = scheduleRecoverySchema.parse({ ...body, matchId });

    const scheduled = await DetectiveOrchestrator.orchestrateRecoverySchedule({
      matchId,
      actorUid: user.uid,
      actorIsStaff: isStaffRole(user.role),
      handoffMode: parsed.handoffMode,
      meetingLocation: parsed.meetingLocation,
      scheduledWindowLabel: parsed.scheduledWindowLabel,
    });

    return NextResponse.json({
      recovery: {
        matchId: scheduled.matchId,
        status: scheduled.status,
        handoffMode: scheduled.handoffMode,
        meetingLocation: scheduled.meetingLocation,
        scheduledWindowLabel: scheduled.scheduledWindowLabel,
        handoffCode: scheduled.handoffCode,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { matchId } = await context.params;
    enforceRateLimit({
      key: `recovery:confirm:${user.uid}:${matchId}`,
      maxRequests: 10,
      windowMs: 300_000,
    });
    const body = await req.json();
    const parsed = confirmRecoveryBodySchema.parse(body);

    const recovery =
      await DetectiveOrchestrator.orchestrateRecoveryConfirmation({
        matchId,
        actorUid: user.uid,
        actorIsStaff: isStaffRole(user.role),
        handoffCode: parsed.handoffCode,
      });

    return NextResponse.json({ recovery });
  } catch (error) {
    return handleApiError(error);
  }
}
