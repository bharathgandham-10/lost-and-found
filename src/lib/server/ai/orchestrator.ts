import "server-only";

import { Timestamp } from "firebase-admin/firestore";
import {
  defaultGeminiGateway,
  type GeminiGateway,
} from "@/lib/server/ai/gemini-client";
import {
  type ComparableReport,
  runMatchingAgent,
} from "@/lib/server/ai/matching-agent";
import { runNotificationAgent } from "@/lib/server/ai/notification-agent";
import {
  analyzeReportWithAgents,
  resolveImagePayloads,
} from "@/lib/server/ai/pipeline";
import {
  confirmPartyRecovery,
  initializeRecoveryRecord,
  scheduleRecoveryHandoff,
} from "@/lib/server/ai/recovery-agent";
import type { ReportAiAnalysis, WeightedMatchResult } from "@/lib/server/ai/types";
import {
  evaluateVerificationSubmission,
  generateVerificationChallenge,
  type VerificationEvaluationResult,
} from "@/lib/server/ai/verification-agent";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import type { GeoLocation, ItemCategory } from "@/types";

export type WorkflowState =
  | "submitted"
  | "analyzing_submission"
  | "matching_candidates"
  | "notifying_matches"
  | "awaiting_verification"
  | "evaluating_verification"
  | "human_review_required"
  | "coordinating_recovery"
  | "awaiting_dual_confirmation"
  | "recovered"
  | "failed"
  | "dismissed";

export interface AgentStepTrace {
  agentName:
    | "ImageIntelligenceAgent"
    | "DescriptionAgent"
    | "MatchingAgent"
    | "VerificationAgent"
    | "NotificationAgent"
    | "RecoveryAgent"
    | "DetectiveOrchestrator";
  stage: WorkflowState;
  status: "completed" | "failed" | "skipped";
  inputSummary: Record<string, unknown>;
  outputSummary: Record<string, unknown>;
  startedAt: string;
  finishedAt: string;
  error?: string;
}

export interface PersistentWorkflowRecord {
  id: string;
  reportId: string;
  reportType: "lost" | "found";
  reporterId: string;
  state: WorkflowState;
  rankedMatchIds: string[];
  activeMatchId: string | null;
  steps: AgentStepTrace[];
  failedStage: WorkflowState | null;
  lastError: string | null;
  retryCount: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  workflowId: string;
  actorUid: string;
  agent: string;
  action: string;
  fromState: WorkflowState | null;
  toState: WorkflowState;
  metadata: Record<string, unknown>;
  createdAt: string;
}

async function appendAuditLog(params: {
  workflowId: string;
  actorUid: string;
  agent: string;
  action: string;
  fromState: WorkflowState | null;
  toState: WorkflowState;
  metadata?: Record<string, unknown>;
}) {
  const db = getAdminDb();
  const logRef = db.collection("agentAuditLogs").doc();
  const now = nowTimestamp();
  await logRef.set({
    id: logRef.id,
    workflowId: params.workflowId,
    actorUid: params.actorUid,
    agent: params.agent,
    action: params.action,
    fromState: params.fromState,
    toState: params.toState,
    metadata: params.metadata ?? {},
    createdAt: now,
  });
}

async function transitionWorkflowState(params: {
  workflowId: string;
  fromState: WorkflowState | null;
  toState: WorkflowState;
  actorUid: string;
  agent: string;
  action: string;
  stepTrace?: AgentStepTrace;
  patch?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}) {
  const db = getAdminDb();
  const wfRef = db.collection("agentWorkflows").doc(params.workflowId);
  const now = nowTimestamp();

  const updatePayload: Record<string, unknown> = {
    state: params.toState,
    updatedAt: now,
    ...(params.patch ?? {}),
  };

  if (params.stepTrace) {
    const snap = await wfRef.get();
    const existingSteps = Array.isArray(snap.data()?.steps)
      ? (snap.data()?.steps as AgentStepTrace[])
      : [];
    updatePayload.steps = [...existingSteps, params.stepTrace];
  }

  await wfRef.set(updatePayload, { merge: true });

  await appendAuditLog({
    workflowId: params.workflowId,
    actorUid: params.actorUid,
    agent: params.agent,
    action: params.action,
    fromState: params.fromState,
    toState: params.toState,
    metadata: params.metadata,
  });
}

function buildComparable(
  doc: Record<string, unknown>,
  type: "lost" | "found",
  images?: Awaited<ReturnType<typeof resolveImagePayloads>>
): ComparableReport {
  const ai = doc.aiAnalysis as Partial<ReportAiAnalysis> | undefined;
  const descEx = ai?.descriptionExtraction;
  const imgInt = ai?.imageIntelligence ?? null;
  const attrs = (doc.attributes ?? {}) as {
    colors?: string[];
    brand?: string;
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

/**
 * Central Detective Orchestrator
 * Coordinates all 6 agents across persistent Firestore workflow states,
 * immutable audit logs, security gates, and stage-level failure recovery.
 */
export const DetectiveOrchestrator = {
  async orchestrateReportSubmission(
    params: {
      reportId: string;
      reportType: "lost" | "found";
      actorUid: string;
      isDemo?: boolean;
      retryCount?: number;
    },
    gateway: GeminiGateway = defaultGeminiGateway
  ): Promise<{
    workflowId: string;
    state: WorkflowState;
    aiAnalysis: ReportAiAnalysis;
    rankedMatches: WeightedMatchResult[];
  }> {
    const db = getAdminDb();
    const workflowId = params.reportId;
    const collectionName =
      params.reportType === "lost" ? "lostReports" : "foundReports";
    const reportRef = db.collection(collectionName).doc(params.reportId);
    const reportSnap = await reportRef.get();

    if (!reportSnap.exists) {
      throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
    }

    const reportData = reportSnap.data() as Record<string, unknown>;
    const now = nowTimestamp();

    const wfRef = db.collection("agentWorkflows").doc(workflowId);
    const existingWf = await wfRef.get();
    const preservedSteps = Array.isArray(existingWf.data()?.steps)
      ? (existingWf.data()?.steps as AgentStepTrace[])
      : [];

    await wfRef.set({
      id: workflowId,
      reportId: params.reportId,
      reportType: params.reportType,
      reporterId: params.actorUid,
      state: "submitted" as WorkflowState,
      rankedMatchIds: [],
      activeMatchId: null,
      steps: preservedSteps,
      failedStage: null,
      lastError: null,
      retryCount:
        params.retryCount ?? Number(existingWf.data()?.retryCount ?? 0),
      isDemo: Boolean(params.isDemo),
      createdAt: existingWf.exists ? existingWf.data()?.createdAt ?? now : now,
      updatedAt: now,
    });

    await appendAuditLog({
      workflowId,
      actorUid: params.actorUid,
      agent: "DetectiveOrchestrator",
      action: "WORKFLOW_STARTED",
      fromState: null,
      toState: "submitted",
      metadata: { reportType: params.reportType, reportId: params.reportId },
    });

    let currentStage: WorkflowState = "analyzing_submission";
    try {
      // Stage 1: Image Intelligence + Description Extraction Agents
      const analyzeStart = new Date().toISOString();
      const imageUrls = Array.isArray(reportData.imageUrls)
        ? (reportData.imageUrls as string[])
        : [];
      const privateDetails =
        params.reportType === "lost"
          ? String(reportData.additionalIdentifyingInfo ?? "")
          : String(reportData.hiddenVerificationTrait ?? "");

      const { aiAnalysis, images } = await analyzeReportWithAgents(
        {
          title: String(reportData.title ?? ""),
          description: String(reportData.description ?? ""),
          category: reportData.category as ItemCategory,
          color: reportData.color ? String(reportData.color) : undefined,
          brand: reportData.brand ? String(reportData.brand) : undefined,
          privateDetails,
          imageUrls,
        },
        gateway
      );

      await reportRef.update({
        aiAnalysis,
        title: aiAnalysis.descriptionExtraction.normalizedTitle || reportData.title,
        description:
          aiAnalysis.descriptionExtraction.normalizedDescription ||
          reportData.description,
        attributes: {
          colors: aiAnalysis.descriptionExtraction.colors,
          brand: aiAnalysis.descriptionExtraction.brand ?? undefined,
          material: aiAnalysis.descriptionExtraction.material ?? undefined,
          distinguishingFeatures:
            params.reportType === "lost"
              ? aiAnalysis.descriptionExtraction.distinctiveCharacteristics
              : ["Hidden verification traits stored securely"],
          aiConfidence: aiAnalysis.imageIntelligence?.qualityScore ?? undefined,
          extractedKeywords: aiAnalysis.descriptionExtraction.searchKeywords,
        },
        updatedAt: nowTimestamp(),
      });

      const refreshedReport = (await reportRef.get()).data() as Record<
        string,
        unknown
      >;

      await transitionWorkflowState({
        workflowId,
        fromState: "submitted",
        toState: "analyzing_submission",
        actorUid: params.actorUid,
        agent: "ImageIntelligenceAgent+DescriptionAgent",
        action: "SUBMISSION_ANALYZED",
        stepTrace: {
          agentName: "DescriptionAgent",
          stage: "analyzing_submission",
          status: "completed",
          inputSummary: {
            imageCount: images.length,
            category: reportData.category,
          },
          outputSummary: {
            aiStatus: aiAnalysis.status,
            hasImageAnalysis: Boolean(aiAnalysis.imageIntelligence),
            keywordCount: aiAnalysis.descriptionExtraction.searchKeywords.length,
          },
          startedAt: analyzeStart,
          finishedAt: new Date().toISOString(),
        },
      });

      // Stage 2: Matching Agent + Ranking
      currentStage = "matching_candidates";
      const matchStart = new Date().toISOString();
      const oppositeCollection =
        params.reportType === "lost" ? "foundReports" : "lostReports";

      const candidateSnap = await db
        .collection(oppositeCollection)
        .where("status", "in", ["open", "matched"])
        .where("category", "==", refreshedReport.category as ItemCategory)
        .limit(20)
        .get();

      const evaluatedMatches: Array<{
        result: WeightedMatchResult;
        lostDoc: Record<string, unknown>;
        foundDoc: Record<string, unknown>;
      }> = [];

      for (const candidateDoc of candidateSnap.docs) {
        const candidateData = candidateDoc.data() as Record<string, unknown>;
        if (Boolean(candidateData.isDemo) !== Boolean(refreshedReport.isDemo)) {
          continue;
        }
        if (candidateData.reporterId === refreshedReport.reporterId) {
          continue;
        }

        const lostDoc =
          params.reportType === "lost" ? refreshedReport : candidateData;
        const foundDoc =
          params.reportType === "found" ? refreshedReport : candidateData;

        const candidateImages = await resolveImagePayloads(
          Array.isArray(candidateData.imageUrls)
            ? (candidateData.imageUrls as string[])
            : []
        );

        const matchResult = await runMatchingAgent(
          buildComparable(
            lostDoc,
            "lost",
            params.reportType === "lost" ? images : candidateImages
          ),
          buildComparable(
            foundDoc,
            "found",
            params.reportType === "found" ? images : candidateImages
          ),
          gateway
        );

        if (
          matchResult.recommendedNextAction !== "dismiss_incompatible" &&
          matchResult.confidenceScore >= 55
        ) {
          evaluatedMatches.push({ result: matchResult, lostDoc, foundDoc });
        }
      }

      // Orchestrator ranks candidates descending by confidenceScore
      evaluatedMatches.sort(
        (a, b) => b.result.confidenceScore - a.result.confidenceScore
      );

      const rankedMatchIds = evaluatedMatches.map(
        ({ result }) => `${result.lostReportId}_${result.foundReportId}`
      );

      await transitionWorkflowState({
        workflowId,
        fromState: "analyzing_submission",
        toState: "matching_candidates",
        actorUid: params.actorUid,
        agent: "MatchingAgent",
        action: "CANDIDATES_RANKED",
        patch: {
          rankedMatchIds,
          activeMatchId: rankedMatchIds[0] ?? null,
        },
        stepTrace: {
          agentName: "MatchingAgent",
          stage: "matching_candidates",
          status: "completed",
          inputSummary: { inspectedCandidates: candidateSnap.size },
          outputSummary: {
            qualifiedMatches: evaluatedMatches.length,
            topScore: evaluatedMatches[0]?.result.confidenceScore ?? 0,
          },
          startedAt: matchStart,
          finishedAt: new Date().toISOString(),
        },
      });

      // Stage 3: Persist Matches, Generate Blind Verification Questions & Notify Users
      currentStage = "notifying_matches";
      const notifyStart = new Date().toISOString();
      let notifiedCount = 0;

      for (const { result, lostDoc, foundDoc } of evaluatedMatches) {
        const matchId = `${result.lostReportId}_${result.foundReportId}`;
        const matchRef = db.collection("matches").doc(matchId);
        const alreadyExists = (await matchRef.get()).exists;

        if (!alreadyExists) {
          const isSuspicious = Boolean(
            (foundDoc.suspiciousFlag as { flagged?: boolean } | undefined)
              ?.flagged ||
              (lostDoc.suspiciousFlag as { flagged?: boolean } | undefined)
                ?.flagged
          );

          const challenge = await generateVerificationChallenge(
            {
              category: String(foundDoc.category ?? "other"),
              title: String(foundDoc.title ?? "Belonging"),
              hiddenVerificationTrait: String(
                foundDoc.hiddenVerificationTrait ?? ""
              ),
              brand: foundDoc.brand ? String(foundDoc.brand) : null,
              colors: (foundDoc.attributes as { colors?: string[] } | undefined)
                ?.colors,
            },
            gateway
          );

          const matchStatus =
            isSuspicious ||
            result.recommendedNextAction === "staff_manual_review"
              ? "needs_staff_review"
              : "suggested";

          const ts = nowTimestamp();
          const batch = db.batch();
          batch.set(matchRef, {
            id: matchId,
            workflowId,
            lostReportId: result.lostReportId,
            foundReportId: result.foundReportId,
            lostUserId: lostDoc.reporterId,
            foundUserId: foundDoc.reporterId,
            score: result.confidenceScore,
            confidenceScore: result.confidenceScore,
            isHeuristicScoreOnly: true,
            confidenceDisclaimer: result.confidenceDisclaimer,
            scoreBreakdown: result.scoreBreakdown,
            matchingAttributes: result.matchingAttributes,
            conflictingAttributes: result.conflictingAttributes,
            explanation: result.explanation,
            rationale: [result.explanation],
            recommendedNextAction: result.recommendedNextAction,
            analyzedByModel: result.analyzedByModel,
            status: matchStatus,
            isDemo: Boolean(params.isDemo),
            createdAt: ts,
            updatedAt: ts,
          });

          batch.set(db.collection("verificationChallenges").doc(matchId), {
            id: matchId,
            matchId,
            workflowId,
            lostReportId: result.lostReportId,
            foundReportId: result.foundReportId,
            lostUserId: lostDoc.reporterId,
            foundUserId: foundDoc.reporterId,
            questions: challenge.questions,
            expectedFacts: challenge.expectedFacts,
            expectedKeywords: challenge.expectedKeywords,
            generatedByModel: challenge.generatedByModel,
            submittedAnswers: {},
            attemptCount: 0,
            maxAttempts: 2,
            decision: "pending",
            confidence: 0,
            isDemo: Boolean(params.isDemo),
            createdAt: ts,
            updatedAt: ts,
          });

          batch.update(
            db.collection("lostReports").doc(result.lostReportId),
            { status: "matched", updatedAt: ts }
          );
          batch.update(
            db.collection("foundReports").doc(result.foundReportId),
            { status: "matched", updatedAt: ts }
          );
          await batch.commit();
        }

        // Send privacy-safe alert via Notification Agent (deduplicated; no confidential traits or contact info)
        const lostLoc = foundDoc.location as { building?: string } | undefined;
        const notifRes = await runNotificationAgent({
          userId: String(lostDoc.reporterId),
          eventType: "match_found",
          matchId,
          safeItemLabel: String(lostDoc.category ?? "belonging"),
          approximateZone: lostLoc?.building ?? "campus",
          linkUrl: `/matches?match=${matchId}`,
          isDemo: Boolean(params.isDemo),
        });
        if (notifRes.dispatched) notifiedCount++;
      }

      const finalState: WorkflowState =
        evaluatedMatches.length > 0 ? "awaiting_verification" : "submitted";

      await transitionWorkflowState({
        workflowId,
        fromState: "matching_candidates",
        toState: finalState,
        actorUid: params.actorUid,
        agent: "VerificationAgent+NotificationAgent",
        action:
          evaluatedMatches.length > 0
            ? "CHALLENGES_AND_ALERTS_READY"
            : "NO_MATCHES_YET_MONITORING",
        stepTrace: {
          agentName: "NotificationAgent",
          stage: "notifying_matches",
          status: evaluatedMatches.length > 0 ? "completed" : "skipped",
          inputSummary: { matchCount: evaluatedMatches.length },
          outputSummary: { notificationsDispatched: notifiedCount },
          startedAt: notifyStart,
          finishedAt: new Date().toISOString(),
        },
      });

      return {
        workflowId,
        state: finalState,
        aiAnalysis,
        rankedMatches: evaluatedMatches.map((e) => e.result),
      };
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Unknown orchestrator failure";
      await transitionWorkflowState({
        workflowId,
        fromState: currentStage,
        toState: "failed",
        actorUid: params.actorUid,
        agent: "DetectiveOrchestrator",
        action: "WORKFLOW_FAILED",
        patch: {
          failedStage: currentStage,
          lastError: errorMessage,
        },
        stepTrace: {
          agentName: "DetectiveOrchestrator",
          stage: currentStage,
          status: "failed",
          inputSummary: { reportId: params.reportId },
          outputSummary: {},
          startedAt: new Date().toISOString(),
          finishedAt: new Date().toISOString(),
          error: errorMessage,
        },
      });
      throw err;
    }
  },

  async orchestrateVerificationSubmission(
    params: {
      matchId: string;
      actorUid: string;
      actorIsStaff: boolean;
      answers: Record<string, string>;
    },
    gateway: GeminiGateway = defaultGeminiGateway
  ): Promise<VerificationEvaluationResult & { attemptCount: number; maxAttempts: number }> {
    const db = getAdminDb();
    const challengeRef = db
      .collection("verificationChallenges")
      .doc(params.matchId);
    const matchRef = db.collection("matches").doc(params.matchId);

    const [challengeSnap, matchSnap] = await Promise.all([
      challengeRef.get(),
      matchRef.get(),
    ]);

    if (!challengeSnap.exists || !matchSnap.exists) {
      throw new ApiError(
        404,
        "CHALLENGE_NOT_FOUND",
        "Verification challenge not found."
      );
    }

    const challenge = challengeSnap.data() as Record<string, unknown>;
    const match = matchSnap.data() as Record<string, unknown>;
    const workflowId = String(match.workflowId ?? match.lostReportId);

    if (challenge.lostUserId !== params.actorUid && !params.actorIsStaff) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only the lost-item reporter can answer this verification challenge."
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
        "Maximum verification attempts reached. This claim requires campus staff review."
      );
    }

    const [lostSnap, foundSnap] = await Promise.all([
      db.collection("lostReports").doc(String(match.lostReportId)).get(),
      db.collection("foundReports").doc(String(match.foundReportId)).get(),
    ]);
    const isSuspiciousCase = Boolean(
      lostSnap.data()?.suspiciousFlag?.flagged ||
        foundSnap.data()?.suspiciousFlag?.flagged
    );

    const startedAt = new Date().toISOString();
    const nextAttempts = attemptCount + 1;

    const evaluation = await evaluateVerificationSubmission(
      {
        questions: (challenge.questions ?? []) as Array<{
          id: string;
          prompt: string;
          hint?: string;
        }>,
        expectedFacts: (challenge.expectedFacts ?? []) as string[],
        expectedKeywords: (challenge.expectedKeywords ?? []) as string[],
        submittedAnswers: params.answers,
        attemptCountAfterSubmit: nextAttempts,
        maxAttempts,
        isSuspiciousCase,
        matchConfidenceScore: Number(match.score ?? 0),
      },
      gateway
    );

    const now = nowTimestamp();
    const nextMatchStatus =
      evaluation.decision === "verified"
        ? "verified"
        : evaluation.decision === "needs_staff_review"
          ? "needs_staff_review"
          : "verification_in_progress";

    await db.runTransaction(async (tx) => {
      tx.update(challengeRef, {
        submittedAnswers: params.answers,
        attemptCount: nextAttempts,
        decision: evaluation.decision,
        confidence: evaluation.confidence,
        reasoning: evaluation.reasoning,
        evaluatedByModel: evaluation.evaluatedByModel,
        updatedAt: now,
      });
      tx.update(matchRef, {
        status: nextMatchStatus,
        updatedAt: now,
      });
    });

    let nextWorkflowState: WorkflowState = "awaiting_verification";
    if (evaluation.decision === "verified") {
      nextWorkflowState = "coordinating_recovery";
      await initializeRecoveryRecord({
        matchId: params.matchId,
        lostReportId: String(match.lostReportId),
        foundReportId: String(match.foundReportId),
        lostUserId: String(match.lostUserId),
        foundUserId: String(match.foundUserId),
        preferredVenueName: foundSnap.data()?.venueName
          ? String(foundSnap.data()?.venueName)
          : null,
        isDemo: Boolean(match.isDemo),
      });

      await runNotificationAgent({
        userId: String(match.lostUserId),
        eventType: "verification_passed",
        matchId: params.matchId,
        safeItemLabel: String(lostSnap.data()?.category ?? "belonging"),
        linkUrl: `/verify?match=${params.matchId}`,
        isDemo: Boolean(match.isDemo),
      });
    } else if (evaluation.decision === "needs_staff_review") {
      nextWorkflowState = "human_review_required";
      await runNotificationAgent({
        userId: String(match.lostUserId),
        eventType: "verification_review",
        matchId: params.matchId,
        safeItemLabel: String(lostSnap.data()?.category ?? "belonging"),
        linkUrl: `/verify?match=${params.matchId}`,
        isDemo: Boolean(match.isDemo),
      });
    }

    await transitionWorkflowState({
      workflowId,
      fromState: "awaiting_verification",
      toState: nextWorkflowState,
      actorUid: params.actorUid,
      agent: "VerificationAgent",
      action: `VERIFICATION_${evaluation.decision.toUpperCase()}`,
      patch: { activeMatchId: params.matchId },
      stepTrace: {
        agentName: "VerificationAgent",
        stage: "evaluating_verification",
        status: "completed",
        inputSummary: {
          matchId: params.matchId,
          attempt: nextAttempts,
          isSuspiciousCase,
        },
        outputSummary: {
          decision: evaluation.decision,
          confidence: evaluation.confidence,
          requiresHumanReview: evaluation.requiresHumanReview,
        },
        startedAt,
        finishedAt: new Date().toISOString(),
      },
      metadata: {
        matchId: params.matchId,
        decision: evaluation.decision,
        requiresHumanReview: evaluation.requiresHumanReview,
      },
    });

    return {
      ...evaluation,
      attemptCount: nextAttempts,
      maxAttempts,
    };
  },

  async orchestrateRecoverySchedule(params: {
    matchId: string;
    actorUid: string;
    actorIsStaff: boolean;
    handoffMode: "venue_desk" | "safe_meetup";
    meetingLocation: string;
    scheduledWindowLabel: string;
  }) {
    const startedAt = new Date().toISOString();
    const scheduled = await scheduleRecoveryHandoff(params);
    const db = getAdminDb();
    const matchSnap = await db.collection("matches").doc(params.matchId).get();
    const workflowId = String(
      matchSnap.data()?.workflowId ?? matchSnap.data()?.lostReportId ?? params.matchId
    );

    await runNotificationAgent({
      userId: scheduled.foundUserId,
      eventType: "recovery_scheduled",
      matchId: params.matchId,
      safeItemLabel: "matched belonging",
      approximateZone: params.meetingLocation,
      linkUrl: `/verify?match=${params.matchId}`,
      isDemo: scheduled.isDemo,
    });

    await transitionWorkflowState({
      workflowId,
      fromState: "coordinating_recovery",
      toState: "awaiting_dual_confirmation",
      actorUid: params.actorUid,
      agent: "RecoveryAgent",
      action: "RECOVERY_SCHEDULED",
      stepTrace: {
        agentName: "RecoveryAgent",
        stage: "coordinating_recovery",
        status: "completed",
        inputSummary: {
          matchId: params.matchId,
          handoffMode: params.handoffMode,
        },
        outputSummary: {
          status: "scheduled",
          meetingLocation: params.meetingLocation,
        },
        startedAt,
        finishedAt: new Date().toISOString(),
      },
    });

    return scheduled;
  },

  async orchestrateRecoveryConfirmation(params: {
    matchId: string;
    actorUid: string;
    actorIsStaff: boolean;
    handoffCode?: string;
  }) {
    const startedAt = new Date().toISOString();
    const result = await confirmPartyRecovery(params);
    const db = getAdminDb();
    const matchSnap = await db.collection("matches").doc(params.matchId).get();
    const matchData = matchSnap.data() ?? {};
    const workflowId = String(
      matchData.workflowId ?? matchData.lostReportId ?? params.matchId
    );

    if (result.status === "completed") {
      await Promise.all([
        runNotificationAgent({
          userId: result.lostUserId,
          eventType: "item_recovered",
          matchId: params.matchId,
          safeItemLabel: "your item",
          linkUrl: "/dashboard",
          isDemo: Boolean(matchData.isDemo),
        }),
        runNotificationAgent({
          userId: result.foundUserId,
          eventType: "item_recovered",
          matchId: params.matchId,
          safeItemLabel: "found item",
          linkUrl: "/dashboard",
          isDemo: Boolean(matchData.isDemo),
        }),
      ]);

      await transitionWorkflowState({
        workflowId,
        fromState: "awaiting_dual_confirmation",
        toState: "recovered",
        actorUid: params.actorUid,
        agent: "RecoveryAgent",
        action: "DUAL_RECOVERY_CONFIRMED",
        stepTrace: {
          agentName: "RecoveryAgent",
          stage: "recovered",
          status: "completed",
          inputSummary: { matchId: params.matchId },
          outputSummary: {
            lostPartyConfirmed: true,
            foundPartyConfirmed: true,
            completedAt: result.completedAt,
          },
          startedAt,
          finishedAt: new Date().toISOString(),
        },
      });
    } else {
      const targetParty = result.lostPartyConfirmed
        ? result.foundUserId
        : result.lostUserId;
      await runNotificationAgent({
        userId: targetParty,
        eventType: "recovery_confirmation_pending",
        matchId: params.matchId,
        safeItemLabel: "matched item",
        linkUrl: `/verify?match=${params.matchId}`,
        isDemo: Boolean(matchData.isDemo),
      });

      await appendAuditLog({
        workflowId,
        actorUid: params.actorUid,
        agent: "RecoveryAgent",
        action: "SINGLE_PARTY_CONFIRMED_AWAITING_COUNTERPARTY",
        fromState: "awaiting_dual_confirmation",
        toState: "awaiting_dual_confirmation",
        metadata: {
          lostPartyConfirmed: result.lostPartyConfirmed,
          foundPartyConfirmed: result.foundPartyConfirmed,
        },
      });
    }

    return result;
  },

  /**
   * Resumes an interrupted/failed workflow cleanly from its failedStage
   * without duplicating already persisted matches or notifications.
   */
  async recoverFailedWorkflow(
    workflowId: string,
    actorUid: string,
    gateway: GeminiGateway = defaultGeminiGateway
  ) {
    const db = getAdminDb();
    const wfRef = db.collection("agentWorkflows").doc(workflowId);
    const snap = await wfRef.get();
    if (!snap.exists) {
      throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
    }

    const wf = snap.data() as Record<string, unknown>;
    if (wf.state !== "failed") {
      throw new ApiError(
        409,
        "WORKFLOW_NOT_FAILED",
        `Workflow is in state '${String(wf.state)}' and does not need failure recovery.`
      );
    }

    const nextRetry = Number(wf.retryCount ?? 0) + 1;
    await wfRef.update({
      retryCount: nextRetry,
      lastError: null,
      updatedAt: Timestamp.now(),
    });

    await appendAuditLog({
      workflowId,
      actorUid,
      agent: "DetectiveOrchestrator",
      action: "FAILURE_RECOVERY_STARTED",
      fromState: "failed",
      toState: "submitted",
      metadata: {
        failedStage: wf.failedStage,
        retryCount: nextRetry,
      },
    });

    return this.orchestrateReportSubmission(
      {
        reportId: String(wf.reportId),
        reportType: wf.reportType as "lost" | "found",
        actorUid: String(wf.reporterId),
        isDemo: Boolean(wf.isDemo),
        retryCount: nextRetry,
      },
      gateway
    );
  },
};
