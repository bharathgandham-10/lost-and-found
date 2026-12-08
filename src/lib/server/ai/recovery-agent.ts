import "server-only";

import { SAFE_HANDOFF_VENUES } from "@/lib/constants";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import {
  generateHandoffCode,
  hashHandoffCode,
  nowTimestamp,
  timestampToIso,
  verifyHandoffCodeHash,
} from "@/lib/server/security";

export interface RecoveryInitializationInput {
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  lostUserId: string;
  foundUserId: string;
  preferredVenueName?: string | null;
  isDemo?: boolean;
}

export interface RecoveryScheduleInput {
  matchId: string;
  actorUid: string;
  actorIsStaff: boolean;
  handoffMode: "venue_desk" | "safe_meetup";
  meetingLocation: string;
  scheduledWindowLabel: string;
}

export interface RecoveryConfirmationInput {
  matchId: string;
  actorUid: string;
  actorIsStaff: boolean;
  handoffCode?: string;
}

export interface RecoveryConfirmationResult {
  status: "awaiting_counterparty" | "completed";
  lostPartyConfirmed: boolean;
  foundPartyConfirmed: boolean;
  lostUserId: string;
  foundUserId: string;
  lostReportId: string;
  foundReportId: string;
  completedAt: string | null;
}

/**
 * Agent 6 — Recovery Agent
 * Coordinates safe, privacy-preserving handoff after ownership verification.
 * Requires both parties' confirmation before closing reports as `recovered`
 * and prevents repeated recovery operations or contact-info leakage.
 */
export async function initializeRecoveryRecord(
  input: RecoveryInitializationInput
) {
  const db = getAdminDb();
  const recRef = db.collection("recoveryRecords").doc(input.matchId);
  const existing = await recRef.get();
  if (existing.exists) {
    return existing.data() as Record<string, unknown>;
  }

  const now = nowTimestamp();
  const defaultLocation =
    input.preferredVenueName || SAFE_HANDOFF_VENUES[0].name;

  const record = {
    id: input.matchId,
    matchId: input.matchId,
    lostReportId: input.lostReportId,
    foundReportId: input.foundReportId,
    lostUserId: input.lostUserId,
    foundUserId: input.foundUserId,
    handoffMode: "venue_desk",
    meetingLocation: defaultLocation,
    scheduledWindowLabel: null,
    handoffCodeHash: null,
    handoffCodeMasked: null,
    lostPartyConfirmed: false,
    foundPartyConfirmed: false,
    status: "awaiting_schedule",
    isDemo: Boolean(input.isDemo),
    createdAt: now,
    updatedAt: now,
  };

  await recRef.set(record);
  return record;
}

export async function scheduleRecoveryHandoff(input: RecoveryScheduleInput) {
  const db = getAdminDb();
  const matchSnap = await db.collection("matches").doc(input.matchId).get();
  if (!matchSnap.exists) {
    throw new ApiError(404, "MATCH_NOT_FOUND", "Match record not found.");
  }

  const match = matchSnap.data() as Record<string, unknown>;
  if (match.lostUserId !== input.actorUid && !input.actorIsStaff) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only the verified owner or campus staff can schedule pickup."
    );
  }
  if (match.status !== "verified") {
    throw new ApiError(
      409,
      "NOT_VERIFIED",
      "Ownership must be verified before scheduling recovery."
    );
  }

  const recRef = db.collection("recoveryRecords").doc(input.matchId);
  const existingRec = await recRef.get();
  if (existingRec.exists && existingRec.data()?.status === "completed") {
    throw new ApiError(
      409,
      "ALREADY_COMPLETED",
      "Recovery has already been completed for this match."
    );
  }

  const rawCode = generateHandoffCode();
  const codeHash = hashHandoffCode(rawCode);
  const maskedCode = `${rawCode.slice(0, 4)}***${rawCode.slice(-1)}`;
  const now = nowTimestamp();

  await recRef.set(
    {
      id: input.matchId,
      matchId: input.matchId,
      lostReportId: match.lostReportId,
      foundReportId: match.foundReportId,
      lostUserId: match.lostUserId,
      foundUserId: match.foundUserId,
      handoffMode: input.handoffMode,
      meetingLocation: input.meetingLocation,
      scheduledWindowLabel: input.scheduledWindowLabel,
      handoffCodeHash: codeHash,
      handoffCodeMasked: maskedCode,
      lostPartyConfirmed: false,
      foundPartyConfirmed: false,
      status: "scheduled",
      isDemo: Boolean(match.isDemo),
      updatedAt: now,
    },
    { merge: true }
  );

  return {
    matchId: input.matchId,
    status: "scheduled" as const,
    handoffMode: input.handoffMode,
    meetingLocation: input.meetingLocation,
    scheduledWindowLabel: input.scheduledWindowLabel,
    handoffCode: rawCode,
    lostUserId: String(match.lostUserId),
    foundUserId: String(match.foundUserId),
    isDemo: Boolean(match.isDemo),
  };
}

export async function confirmPartyRecovery(
  input: RecoveryConfirmationInput
): Promise<RecoveryConfirmationResult> {
  const db = getAdminDb();
  const recRef = db.collection("recoveryRecords").doc(input.matchId);

  return db.runTransaction(async (tx) => {
    const recSnap = await tx.get(recRef);
    if (!recSnap.exists) {
      throw new ApiError(
        404,
        "RECOVERY_NOT_FOUND",
        "Recovery record not found."
      );
    }

    const rec = recSnap.data() as Record<string, unknown>;
    if (rec.status === "completed") {
      throw new ApiError(
        409,
        "ALREADY_COMPLETED",
        "Repeated recovery prevented: this match is already marked recovered."
      );
    }
    if (rec.status !== "scheduled") {
      throw new ApiError(
        409,
        "NOT_SCHEDULED",
        "Recovery pickup must be scheduled before confirming handover."
      );
    }

    const isLostOwner = rec.lostUserId === input.actorUid;
    const isFoundSide = rec.foundUserId === input.actorUid || input.actorIsStaff;

    if (!isLostOwner && !isFoundSide) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You are not authorized to confirm recovery for this match."
      );
    }

    let lostPartyConfirmed = Boolean(rec.lostPartyConfirmed);
    let foundPartyConfirmed = Boolean(rec.foundPartyConfirmed);

    if (isFoundSide) {
      if (foundPartyConfirmed && !isLostOwner) {
        throw new ApiError(
          409,
          "ALREADY_CONFIRMED_BY_PARTY",
          "Finder/staff side has already confirmed handover."
        );
      }
      const storedHash = String(rec.handoffCodeHash ?? "");
      if (
        !input.handoffCode ||
        !storedHash ||
        !verifyHandoffCodeHash(input.handoffCode, storedHash)
      ) {
        throw new ApiError(
          400,
          "INVALID_HANDOFF_CODE",
          "Valid handoff code is required for finder/staff handover confirmation."
        );
      }
      foundPartyConfirmed = true;
    }

    if (isLostOwner) {
      if (lostPartyConfirmed && !isFoundSide) {
        throw new ApiError(
          409,
          "ALREADY_CONFIRMED_BY_PARTY",
          "Owner has already confirmed item receipt."
        );
      }
      lostPartyConfirmed = true;
    }

    const now = nowTimestamp();
    const bothConfirmed = lostPartyConfirmed && foundPartyConfirmed;

    if (bothConfirmed) {
      tx.update(recRef, {
        lostPartyConfirmed: true,
        foundPartyConfirmed: true,
        status: "completed",
        completedBy: input.actorUid,
        completedAt: now,
        updatedAt: now,
      });

      tx.update(db.collection("matches").doc(input.matchId), {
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

      return {
        status: "completed",
        lostPartyConfirmed: true,
        foundPartyConfirmed: true,
        lostUserId: String(rec.lostUserId),
        foundUserId: String(rec.foundUserId),
        lostReportId: String(rec.lostReportId),
        foundReportId: String(rec.foundReportId),
        completedAt: timestampToIso(now),
      };
    }

    tx.update(recRef, {
      lostPartyConfirmed,
      foundPartyConfirmed,
      updatedAt: now,
    });

    return {
      status: "awaiting_counterparty",
      lostPartyConfirmed,
      foundPartyConfirmed,
      lostUserId: String(rec.lostUserId),
      foundUserId: String(rec.foundUserId),
      lostReportId: String(rec.lostReportId),
      foundReportId: String(rec.foundReportId),
      completedAt: null,
    };
  });
}
