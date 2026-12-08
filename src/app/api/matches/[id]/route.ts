import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import { updateMatchSchema } from "@/lib/server/validation";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;

    const snap = await getAdminDb().collection("matches").doc(id).get();
    if (!snap.exists) {
      throw new ApiError(404, "MATCH_NOT_FOUND", "Match record not found.");
    }

    const match = snap.data() as Record<string, unknown>;
    const isParticipant =
      match.lostUserId === user.uid || match.foundUserId === user.uid;

    if (!isParticipant && !isStaffRole(user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You are not authorized to view this match."
      );
    }

    return NextResponse.json({
      match: {
        ...match,
        createdAt: timestampToIso(match.createdAt),
        updatedAt: timestampToIso(match.updatedAt),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req, ["staff", "admin"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateMatchSchema.parse(body);

    const db = getAdminDb();
    const matchRef = db.collection("matches").doc(id);
    const snap = await matchRef.get();
    if (!snap.exists) {
      throw new ApiError(404, "MATCH_NOT_FOUND", "Match record not found.");
    }

    const match = snap.data() as Record<string, unknown>;
    const now = nowTimestamp();

    await db.runTransaction(async (tx) => {
      tx.update(matchRef, {
        status: parsed.status,
        moderatedBy: user.uid,
        updatedAt: now,
      });

      const verifyRef = db.collection("verificationChallenges").doc(id);
      const verifySnap = await tx.get(verifyRef);
      if (
        verifySnap.exists &&
        (parsed.status === "verified" || parsed.status === "rejected")
      ) {
        tx.update(verifyRef, {
          decision: parsed.status,
          confidence: parsed.status === "verified" ? 100 : 0,
          reasoning:
            parsed.reasoning ??
            (parsed.status === "verified"
              ? "Approved by campus staff."
              : "Rejected by campus staff."),
          updatedAt: now,
        });
      }

      if (parsed.status === "verified") {
        const recRef = db.collection("recoveryRecords").doc(id);
        const recSnap = await tx.get(recRef);
        if (!recSnap.exists) {
          tx.set(recRef, {
            id,
            matchId: id,
            lostReportId: match.lostReportId,
            foundReportId: match.foundReportId,
            lostUserId: match.lostUserId,
            foundUserId: match.foundUserId,
            handoffMode: "venue_desk",
            meetingLocation: "Student Union Information & Lost/Found Desk",
            scheduledWindowLabel: null,
            handoffCodeHash: null,
            handoffCodeMasked: null,
            status: "awaiting_schedule",
            isDemo: Boolean(match.isDemo),
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      const notifRef = db.collection("notifications").doc();
      tx.set(notifRef, {
        id: notifRef.id,
        userId: match.lostUserId,
        type:
          parsed.status === "verified"
            ? "verification_passed"
            : "verification_review",
        title:
          parsed.status === "verified"
            ? "Staff Approved Ownership Verification"
            : "Match Status Updated by Staff",
        body:
          parsed.reasoning ??
          `Match status updated to ${parsed.status.replaceAll("_", " ")}.`,
        linkUrl: `/verify?match=${id}`,
        matchId: id,
        read: false,
        isDemo: Boolean(match.isDemo),
        createdAt: now,
        updatedAt: now,
      });
    });

    const updated = (await matchRef.get()).data() as Record<string, unknown>;
    return NextResponse.json({
      match: {
        ...updated,
        createdAt: timestampToIso(updated.createdAt),
        updatedAt: timestampToIso(updated.updatedAt),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
