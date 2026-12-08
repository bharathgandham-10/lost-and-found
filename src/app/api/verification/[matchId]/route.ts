import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import { submitVerificationAnswersSchema } from "@/lib/server/validation";

function sanitizeChallenge(
  doc: Record<string, unknown>,
  includeSubmittedAnswers: boolean
) {
  return {
    id: doc.id,
    matchId: doc.matchId,
    questions: doc.questions,
    submittedAnswers: includeSubmittedAnswers ? doc.submittedAnswers : {},
    attemptCount: doc.attemptCount,
    maxAttempts: doc.maxAttempts,
    decision: doc.decision,
    confidence: doc.confidence,
    reasoning: doc.reasoning ?? null,
    updatedAt: timestampToIso(doc.updatedAt),
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { matchId } = await context.params;

    const snap = await getAdminDb()
      .collection("verificationChallenges")
      .doc(matchId)
      .get();

    if (!snap.exists) {
      throw new ApiError(
        404,
        "CHALLENGE_NOT_FOUND",
        "Verification challenge not found."
      );
    }

    const challenge = snap.data() as Record<string, unknown>;
    const isParticipant =
      challenge.lostUserId === user.uid || challenge.foundUserId === user.uid;

    if (!isParticipant && !isStaffRole(user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Not authorized to view this verification challenge."
      );
    }

    const showAnswers =
      challenge.lostUserId === user.uid || isStaffRole(user.role);

    return NextResponse.json({
      challenge: sanitizeChallenge(challenge, showAnswers),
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
    const parsed = submitVerificationAnswersSchema.parse(body);

    const db = getAdminDb();
    const challengeRef = db.collection("verificationChallenges").doc(matchId);
    const matchRef = db.collection("matches").doc(matchId);

    const result = await db.runTransaction(async (tx) => {
      const challengeSnap = await tx.get(challengeRef);
      const matchSnap = await tx.get(matchRef);

      if (!challengeSnap.exists || !matchSnap.exists) {
        throw new ApiError(
          404,
          "CHALLENGE_NOT_FOUND",
          "Verification challenge not found."
        );
      }

      const challenge = challengeSnap.data() as Record<string, unknown>;
      const match = matchSnap.data() as Record<string, unknown>;

      if (challenge.lostUserId !== user.uid && !isStaffRole(user.role)) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Only the lost-item reporter can answer this ownership challenge."
        );
      }

      if (challenge.decision === "verified") {
        throw new ApiError(
          409,
          "ALREADY_VERIFIED",
          "Ownership has already been verified."
        );
      }

      const attemptCount = Number(challenge.attemptCount ?? 0);
      const maxAttempts = Number(challenge.maxAttempts ?? 2);

      if (attemptCount >= maxAttempts) {
        throw new ApiError(
          429,
          "MAX_ATTEMPTS_EXCEEDED",
          "Maximum verification attempts reached. This claim is awaiting campus staff review."
        );
      }

      const expectedKeywords = Array.isArray(challenge.expectedKeywords)
        ? (challenge.expectedKeywords as string[])
        : [];
      const combinedResponse = Object.values(parsed.answers)
        .join(" ")
        .toLowerCase();

      const matchedCount = expectedKeywords.filter((kw) =>
        combinedResponse.includes(kw.toLowerCase())
      ).length;

      const nextAttempts = attemptCount + 1;
      const threshold = Math.max(1, Math.ceil(expectedKeywords.length * 0.35));
      const passed = matchedCount >= threshold;

      let decision: "verified" | "needs_staff_review" | "rejected";
      let confidence: number;
      let reasoning: string;

      if (passed) {
        decision = "verified";
        confidence = Math.min(98, 75 + matchedCount * 6);
        reasoning =
          "Submitted identifying traits matched the private found-item record.";
      } else if (nextAttempts >= maxAttempts) {
        decision = "needs_staff_review";
        confidence = 42;
        reasoning =
          "Maximum automated attempts reached; escalated to campus staff for manual ID verification.";
      } else {
        decision = "rejected";
        confidence = 28;
        reasoning =
          "Submitted details did not align closely enough with private traits. One attempt remaining.";
      }

      const now = nowTimestamp();
      tx.update(challengeRef, {
        submittedAnswers: parsed.answers,
        attemptCount: nextAttempts,
        decision,
        confidence,
        reasoning,
        updatedAt: now,
      });

      const nextMatchStatus =
        decision === "verified"
          ? "verified"
          : decision === "needs_staff_review"
            ? "needs_staff_review"
            : "verification_in_progress";

      tx.update(matchRef, {
        status: nextMatchStatus,
        updatedAt: now,
      });

      if (decision === "verified") {
        const recRef = db.collection("recoveryRecords").doc(matchId);
        const recSnap = await tx.get(recRef);
        if (!recSnap.exists) {
          tx.set(recRef, {
            id: matchId,
            matchId,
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

      if (decision === "verified" || decision === "needs_staff_review") {
        const notifRef = db.collection("notifications").doc();
        tx.set(notifRef, {
          id: notifRef.id,
          userId: match.lostUserId,
          type:
            decision === "verified"
              ? "verification_passed"
              : "verification_review",
          title:
            decision === "verified"
              ? "Ownership Verified — Schedule Pickup"
              : "Claim Escalated to Staff",
          body: reasoning,
          linkUrl: `/verify?match=${matchId}`,
          matchId,
          read: false,
          isDemo: Boolean(match.isDemo),
          createdAt: now,
          updatedAt: now,
        });
      }

      return {
        decision,
        confidence,
        reasoning,
        attemptCount: nextAttempts,
        maxAttempts,
      };
    });

    return NextResponse.json({ verification: result });
  } catch (error) {
    return handleApiError(error);
  }
}
