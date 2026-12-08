import "server-only";

import { getMessaging } from "firebase-admin/messaging";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/server/firebase-admin";
import { nowTimestamp } from "@/lib/server/security";

export type NotificationEventType =
  | "match_found"
  | "verification_ready"
  | "verification_passed"
  | "verification_review"
  | "recovery_scheduled"
  | "recovery_confirmation_pending"
  | "item_recovered";

export interface NotificationDispatchInput {
  userId: string;
  eventType: NotificationEventType;
  matchId: string;
  /** Non-confidential label only (e.g., item category or general title) */
  safeItemLabel: string;
  /** Approximate zone/building only; never exact finder address or contact info */
  approximateZone?: string;
  linkUrl: string;
  isDemo?: boolean;
}

export interface NotificationDispatchResult {
  dispatched: boolean;
  deduplicated: boolean;
  notificationId: string | null;
  pushSentCount: number;
  prunedInvalidTokens: number;
}

function buildPrivacySafeCopy(input: NotificationDispatchInput): {
  title: string;
  body: string;
} {
  const zoneText = input.approximateZone ? ` near ${input.approximateZone}` : "";
  switch (input.eventType) {
    case "match_found":
      return {
        title: `Potential Match Found: ${input.safeItemLabel}`,
        body: `A candidate match was detected${zoneText}. Complete private ownership verification to review next steps.`,
      };
    case "verification_ready":
      return {
        title: `Verification Questions Ready`,
        body: `Private ownership questions are ready for your ${input.safeItemLabel} report.`,
      };
    case "verification_passed":
      return {
        title: `Ownership Verified — Schedule Recovery`,
        body: `Verification succeeded for ${input.safeItemLabel}. Choose a staffed campus desk to coordinate handoff.`,
      };
    case "verification_review":
      return {
        title: `Staff Verification Review Queued`,
        body: `A match for ${input.safeItemLabel} requires campus staff verification before handoff.`,
      };
    case "recovery_scheduled":
      return {
        title: `Recovery Pickup Scheduled`,
        body: `Pickup details are confirmed at a staffed campus point for ${input.safeItemLabel}.`,
      };
    case "recovery_confirmation_pending":
      return {
        title: `Confirm Item Recovery`,
        body: `One party has confirmed handover for ${input.safeItemLabel}. Confirm receipt to close the case.`,
      };
    case "item_recovered":
      return {
        title: `Recovery Completed`,
        body: `Both parties confirmed recovery for ${input.safeItemLabel}. The case is now closed.`,
      };
  }
}

/**
 * Agent 5 — Notification Agent
 * Sends privacy-safe in-app + FCM push alerts while deduplicating identical alerts
 * and never exposing confidential item traits or personal contact details.
 */
export async function runNotificationAgent(
  input: NotificationDispatchInput
): Promise<NotificationDispatchResult> {
  if (!isFirebaseAdminConfigured()) {
    return {
      dispatched: false,
      deduplicated: false,
      notificationId: null,
      pushSentCount: 0,
      prunedInvalidTokens: 0,
    };
  }

  const db = getAdminDb();
  const dedupeKey = `${input.userId}:${input.eventType}:${input.matchId}`;

  // Prevent duplicate notifications for the same event & match
  const existingSnap = await db
    .collection("notifications")
    .where("userId", "==", input.userId)
    .where("dedupeKey", "==", dedupeKey)
    .limit(1)
    .get();

  if (!existingSnap.empty) {
    return {
      dispatched: false,
      deduplicated: true,
      notificationId: existingSnap.docs[0].id,
      pushSentCount: 0,
      prunedInvalidTokens: 0,
    };
  }

  const { title, body } = buildPrivacySafeCopy(input);
  const now = nowTimestamp();
  const notifRef = db.collection("notifications").doc();

  await notifRef.set({
    id: notifRef.id,
    userId: input.userId,
    type: input.eventType,
    title,
    body,
    linkUrl: input.linkUrl,
    matchId: input.matchId,
    dedupeKey,
    read: false,
    isDemo: Boolean(input.isDemo),
    createdAt: now,
    updatedAt: now,
  });

  // Check user preferences & dispatch FCM Web Push if tokens exist
  let pushSentCount = 0;
  let prunedInvalidTokens = 0;

  const userRef = db.collection("users").doc(input.userId);
  const userSnap = await userRef.get();
  const userData = userSnap.data() as
    | {
        notificationPrefs?: { pushEnabled?: boolean };
        fcmTokens?: Array<{ token: string }>;
      }
    | undefined;

  const pushEnabled = userData?.notificationPrefs?.pushEnabled !== false;
  const tokens = (userData?.fcmTokens ?? [])
    .map((t) => t.token)
    .filter(Boolean);

  if (pushEnabled && tokens.length > 0) {
    try {
      const messaging = getMessaging();
      const response = await messaging.sendEachForMulticast({
        tokens,
        notification: { title, body },
        data: {
          linkUrl: input.linkUrl,
          matchId: input.matchId,
          eventType: input.eventType,
        },
      });
      pushSentCount = response.successCount;

      const invalidTokens = new Set<string>();
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const code = resp.error?.code ?? "";
          if (
            code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token"
          ) {
            invalidTokens.add(tokens[idx]);
          }
        }
      });

      if (invalidTokens.size > 0) {
        prunedInvalidTokens = invalidTokens.size;
        const retained = (userData?.fcmTokens ?? []).filter(
          (t) => !invalidTokens.has(t.token)
        );
        await userRef.update({ fcmTokens: retained, updatedAt: now });
      }
    } catch {
      // Push failure must not break in-app notification persistence
    }
  }

  return {
    dispatched: true,
    deduplicated: false,
    notificationId: notifRef.id,
    pushSentCount,
    prunedInvalidTokens,
  };
}
