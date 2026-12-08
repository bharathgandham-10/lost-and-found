import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import {
  generateHandoffCode,
  hashHandoffCode,
  nowTimestamp,
  timestampToIso,
  verifyHandoffCodeHash,
} from "@/lib/server/security";
import {
  completeRecoverySchema,
  scheduleRecoverySchema,
} from "@/lib/server/validation";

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

    const db = getAdminDb();
    const matchSnap = await db.collection("matches").doc(matchId).get();
    if (!matchSnap.exists) {
      throw new ApiError(404, "MATCH_NOT_FOUND", "Match record not found.");
    }

    const match = matchSnap.data() as Record<string, unknown>;
    if (match.lostUserId !== user.uid && !isStaffRole(user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only the verified owner or staff can schedule pickup."
      );
    }
    if (match.status !== "verified") {
      throw new ApiError(
        409,
        "NOT_VERIFIED",
        "Ownership must be verified before scheduling recovery."
      );
    }

    const rawCode = generateHandoffCode();
    const codeHash = hashHandoffCode(rawCode);
    const maskedCode = `${rawCode.slice(0, 4)}***${rawCode.slice(-1)}`;
    const now = nowTimestamp();

    const recRef = db.collection("recoveryRecords").doc(matchId);
    await recRef.set(
      {
        id: matchId,
        matchId,
        lostReportId: match.lostReportId,
        foundReportId: match.foundReportId,
        lostUserId: match.lostUserId,
        foundUserId: match.foundUserId,
        handoffMode: parsed.handoffMode,
        meetingLocation: parsed.meetingLocation,
        scheduledWindowLabel: parsed.scheduledWindowLabel,
        handoffCodeHash: codeHash,
        handoffCodeMasked: maskedCode,
        status: "scheduled",
        isDemo: Boolean(match.isDemo),
        updatedAt: now,
      },
      { merge: true }
    );

    const notifRef = db.collection("notifications").doc();
    await notifRef.set({
      id: notifRef.id,
      userId: match.foundUserId,
      type: "recovery_scheduled",
      title: "Pickup Scheduled for Matched Item",
      body: `Owner scheduled handoff at ${parsed.meetingLocation} (${parsed.scheduledWindowLabel}).`,
      linkUrl: `/verify?match=${matchId}`,
      matchId,
      read: false,
      isDemo: Boolean(match.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    // Return plaintext handoffCode ONLY once to the authorized owner scheduling pickup
    return NextResponse.json({
      recovery: {
        matchId,
        status: "scheduled",
        handoffMode: parsed.handoffMode,
        meetingLocation: parsed.meetingLocation,
        scheduledWindowLabel: parsed.scheduledWindowLabel,
        handoffCode: rawCode,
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
    const body = await req.json();
    const parsed = completeRecoverySchema.parse(body);

    const db = getAdminDb();
    const recRef = db.collection("recoveryRecords").doc(matchId);

    const result = await db.runTransaction(async (tx) => {
      const recSnap = await tx.get(recRef);
      if (!recSnap.exists) {
        throw new ApiError(
          404,
          "RECOVERY_NOT_FOUND",
          "Recovery record not found."
        );
      }

      const rec = recSnap.data() as Record<string, unknown>;
      if (rec.foundUserId !== user.uid && !isStaffRole(user.role)) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Only the finder or campus staff can confirm physical handoff."
        );
      }

      if (rec.status === "completed") {
        throw new ApiError(
          409,
          "ALREADY_COMPLETED",
          "This recovery has already been marked as completed."
        );
      }

      const storedHash = String(rec.handoffCodeHash ?? "");
      if (!storedHash || !verifyHandoffCodeHash(parsed.handoffCode, storedHash)) {
        throw new ApiError(
          400,
          "INVALID_HANDOFF_CODE",
          "The handoff code does not match."
        );
      }

      const now = nowTimestamp();
      tx.update(recRef, {
        status: "completed",
        completedBy: user.uid,
        completedAt: now,
        updatedAt: now,
      });

      tx.update(db.collection("matches").doc(matchId), {
        status: "recovered",
        updatedAt: now,
      });
      tx.update(db.collection("lostReports").doc(String(rec.lostReportId)), {
        status: "recovered",
        updatedAt: now,
      });
      tx.update(db.collection("foundReports").doc(String(rec.foundReportId)), {
        status: "recovered",
        updatedAt: now,
      });

      const notifRef = db.collection("notifications").doc();
      tx.set(notifRef, {
        id: notifRef.id,
        userId: rec.lostUserId,
        type: "item_recovered",
        title: "Recovery Completed!",
        body: "Handoff confirmed and both lost/found reports have been closed.",
        linkUrl: "/dashboard",
        matchId,
        read: false,
        isDemo: Boolean(rec.isDemo),
        createdAt: now,
        updatedAt: now,
      });

      return { status: "completed", completedAt: timestampToIso(now) };
    });

    return NextResponse.json({ recovery: result });
  } catch (error) {
    return handleApiError(error);
  }
}
