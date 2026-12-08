import { NextResponse, type NextRequest } from "next/server";
import { DetectiveOrchestrator } from "@/lib/server/ai/orchestrator";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { timestampToIso } from "@/lib/server/security";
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
    enforceRateLimit({
      key: `ai:verify:${user.uid}`,
      maxRequests: 10,
      windowMs: 60_000,
    });

    const { matchId } = await context.params;
    const body = await req.json();
    const parsed = submitVerificationAnswersSchema.parse(body);

    const verification =
      await DetectiveOrchestrator.orchestrateVerificationSubmission({
        matchId,
        actorUid: user.uid,
        actorIsStaff: isStaffRole(user.role),
        answers: parsed.answers,
      });

    return NextResponse.json({ verification });
  } catch (error) {
    return handleApiError(error);
  }
}
