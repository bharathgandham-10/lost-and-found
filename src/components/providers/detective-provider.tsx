"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  buildVerificationQuestions,
  computeSimulatedMatch,
  createFoundItemRecord,
  createLostItemRecord,
  gradeVerificationAnswers,
} from "@/lib/detective-engine";
import {
  CURRENT_USER,
  INITIAL_ITEMS,
  INITIAL_MATCHES,
  INITIAL_NOTIFICATIONS,
} from "@/lib/mock-data";
import type {
  CreateFoundReportInput,
  CreateLostReportInput,
  DetectiveNotification,
  ItemReport,
  ItemStatus,
  MatchCandidate,
  UserRole,
} from "@/types";

const STORAGE_KEY = "lfd_state_v1";

interface DetectiveStoreState {
  role: UserRole;
  items: ItemReport[];
  matches: MatchCandidate[];
  notifications: DetectiveNotification[];
}

const DEFAULT_STATE: DetectiveStoreState = {
  role: "user",
  items: INITIAL_ITEMS,
  matches: INITIAL_MATCHES,
  notifications: INITIAL_NOTIFICATIONS,
};

let clientState: DetectiveStoreState | null = null;
const storeListeners = new Set<() => void>();

function loadClientState(): DetectiveStoreState {
  if (clientState) return clientState;
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DetectiveStoreState>;
      clientState = {
        role: parsed.role ?? DEFAULT_STATE.role,
        items:
          Array.isArray(parsed.items) && parsed.items.length > 0
            ? parsed.items
            : DEFAULT_STATE.items,
        matches: Array.isArray(parsed.matches)
          ? parsed.matches
          : DEFAULT_STATE.matches,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : DEFAULT_STATE.notifications,
      };
      return clientState;
    }
  } catch {
    // Ignore malformed localStorage
  }
  clientState = DEFAULT_STATE;
  return clientState;
}

function updateStore(
  updater: (prev: DetectiveStoreState) => DetectiveStoreState
) {
  const next = updater(loadClientState());
  clientState = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors for large uploaded images
    }
  }
  storeListeners.forEach((listener) => listener());
}

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

const subscribeNoop = () => () => {};
const getServerSnapshot = () => DEFAULT_STATE;

interface DetectiveContextValue {
  isHydrated: boolean;
  currentUser: typeof CURRENT_USER & { role: UserRole };
  setRole: (role: UserRole) => void;
  items: ItemReport[];
  matches: MatchCandidate[];
  notifications: DetectiveNotification[];
  unreadCount: number;
  submitLostReport: (
    input: CreateLostReportInput
  ) => Promise<{ item: ItemReport; newMatches: MatchCandidate[] }>;
  submitFoundReport: (
    input: CreateFoundReportInput
  ) => Promise<{ item: ItemReport; newMatches: MatchCandidate[] }>;
  submitVerificationAnswers: (
    matchId: string,
    answers: Record<string, string>
  ) => Promise<{
    decision: "verified" | "needs_staff_review" | "rejected";
    confidence: number;
    reasoning: string;
  }>;
  scheduleRecovery: (
    matchId: string,
    plan: {
      handoffMode: "venue_desk" | "safe_meetup";
      meetingLocation: string;
      scheduledWindowLabel: string;
    }
  ) => Promise<{ handoffCode: string }>;
  confirmOwnerReceipt: (
    matchId: string
  ) => Promise<{ ok: boolean; message: string }>;
  completeRecovery: (
    matchId: string,
    codeInput: string
  ) => Promise<{ ok: boolean; message: string }>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  adminUpdateMatchDecision: (
    matchId: string,
    decision: "verified" | "rejected"
  ) => void;
  adminUpdateItemStatus: (
    itemId: string,
    status: ItemStatus,
    flagReason?: string
  ) => void;
  archiveUserItem: (itemId: string) => void;
  resetDemoState: () => void;
}

const DetectiveContext = createContext<DetectiveContextValue | null>(null);

export function DetectiveProvider({ children }: { children: React.ReactNode }) {
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const store = useSyncExternalStore(
    subscribeStore,
    loadClientState,
    getServerSnapshot
  );

  const { role, items, matches, notifications } = store;

  const setRole = useCallback((nextRole: UserRole) => {
    updateStore((prev) => ({ ...prev, role: nextRole }));
  }, []);

  const submitLostReport = useCallback(
    async (input: CreateLostReportInput) => {
      await new Promise((r) => setTimeout(r, 350));
      const currentItems = loadClientState().items;
      const isDuplicate = currentItems.some(
        (i) =>
          i.type === "lost" &&
          i.status !== "archived" &&
          i.category === input.category &&
          i.title.trim().toLowerCase() === input.title.trim().toLowerCase() &&
          i.location.label.trim().toLowerCase() ===
            input.location.label.trim().toLowerCase()
      );
      if (isDuplicate) {
        throw new Error(
          "Duplicate submission blocked: an identical lost report already exists for this location."
        );
      }
      const newItem = createLostItemRecord(input, CURRENT_USER);
      const foundCandidates = currentItems.filter(
        (i) =>
          i.type === "found" &&
          i.status !== "recovered" &&
          i.status !== "archived"
      );

      const discoveredMatches: MatchCandidate[] = [];
      foundCandidates.forEach((found) => {
        const result = computeSimulatedMatch(newItem, found);
        if (result) {
          const now = new Date().toISOString();
          discoveredMatches.push({
            id: `match-${newItem.id}-${found.id}`,
            lostItemId: newItem.id,
            foundItemId: found.id,
            lostUserId: newItem.reporterId,
            foundUserId: found.reporterId,
            score: result.score,
            scoreBreakdown: result.breakdown,
            rationale: result.rationale,
            status: "suggested",
            verification: {
              questions: buildVerificationQuestions(found),
              submittedAnswers: {},
              attemptCount: 0,
              maxAttempts: 2,
              decision: "pending",
              confidence: 0,
              updatedAt: now,
            },
            createdAt: now,
            updatedAt: now,
          });
        }
      });

      const finalItem: ItemReport =
        discoveredMatches.length > 0
          ? { ...newItem, status: "matched" }
          : newItem;

      updateStore((prev) => {
        const nextNotifications = [...prev.notifications];
        if (discoveredMatches.length > 0) {
          const top = [...discoveredMatches].sort((a, b) => b.score - a.score)[0];
          nextNotifications.unshift({
            id: `notif-${Date.now().toString(36)}`,
            userId: CURRENT_USER.uid,
            type: "match_found",
            title: `${top.score}% AI Match Found for ${finalItem.title}`,
            body: "Our Matching Agent discovered a candidate found item nearby. Complete ownership verification to unlock pickup.",
            linkUrl: `/matches?match=${top.id}`,
            read: false,
            createdAt: new Date().toISOString(),
          });
        }
        return {
          ...prev,
          items: [finalItem, ...prev.items],
          matches:
            discoveredMatches.length > 0
              ? [...discoveredMatches, ...prev.matches]
              : prev.matches,
          notifications: nextNotifications,
        };
      });

      return { item: finalItem, newMatches: discoveredMatches };
    },
    []
  );

  const submitFoundReport = useCallback(
    async (input: CreateFoundReportInput) => {
      await new Promise((r) => setTimeout(r, 350));
      const currentItems = loadClientState().items;
      const isDuplicate = currentItems.some(
        (i) =>
          i.type === "found" &&
          i.status !== "archived" &&
          i.category === input.category &&
          i.title.trim().toLowerCase() === input.title.trim().toLowerCase() &&
          i.location.label.trim().toLowerCase() ===
            input.location.label.trim().toLowerCase()
      );
      if (isDuplicate) {
        throw new Error(
          "Duplicate submission blocked: an identical found report already exists for this location."
        );
      }
      const newItem = createFoundItemRecord(input, CURRENT_USER);
      const lostCandidates = currentItems.filter(
        (i) =>
          i.type === "lost" &&
          i.status !== "recovered" &&
          i.status !== "archived"
      );

      const discoveredMatches: MatchCandidate[] = [];
      lostCandidates.forEach((lost) => {
        const result = computeSimulatedMatch(lost, newItem);
        if (result) {
          const now = new Date().toISOString();
          discoveredMatches.push({
            id: `match-${lost.id}-${newItem.id}`,
            lostItemId: lost.id,
            foundItemId: newItem.id,
            lostUserId: lost.reporterId,
            foundUserId: newItem.reporterId,
            score: result.score,
            scoreBreakdown: result.breakdown,
            rationale: result.rationale,
            status: "suggested",
            verification: {
              questions: buildVerificationQuestions(newItem),
              submittedAnswers: {},
              attemptCount: 0,
              maxAttempts: 2,
              decision: "pending",
              confidence: 0,
              updatedAt: now,
            },
            createdAt: now,
            updatedAt: now,
          });
        }
      });

      const finalItem: ItemReport =
        discoveredMatches.length > 0
          ? { ...newItem, status: "matched" }
          : newItem;

      updateStore((prev) => {
        const nextNotifications = [...prev.notifications];
        if (discoveredMatches.length > 0) {
          nextNotifications.unshift({
            id: `notif-${Date.now().toString(36)}`,
            userId: CURRENT_USER.uid,
            type: "match_found",
            title: `Found Report Matched (${discoveredMatches[0].score}% Confidence)`,
            body: `Your submission "${finalItem.title}" was automatically paired with an open lost report.`,
            linkUrl: `/matches?match=${discoveredMatches[0].id}`,
            read: false,
            createdAt: new Date().toISOString(),
          });
        }
        return {
          ...prev,
          items: [finalItem, ...prev.items],
          matches:
            discoveredMatches.length > 0
              ? [...discoveredMatches, ...prev.matches]
              : prev.matches,
          notifications: nextNotifications,
        };
      });

      return { item: finalItem, newMatches: discoveredMatches };
    },
    []
  );

  const submitVerificationAnswers = useCallback(
    async (matchId: string, answers: Record<string, string>) => {
      await new Promise((r) => setTimeout(r, 400));
      const target = loadClientState().matches.find((m) => m.id === matchId);
      if (!target) {
        throw new Error("Match record not found.");
      }

      const evaluation = gradeVerificationAnswers(target, answers);
      const now = new Date().toISOString();
      const attemptCount = (target.verification?.attemptCount ?? 0) + 1;

      updateStore((prev) => {
        const nextMatches = prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          const nextStatus =
            evaluation.decision === "verified"
              ? ("verified" as const)
              : evaluation.decision === "needs_staff_review"
                ? ("needs_staff_review" as const)
                : ("verification_in_progress" as const);
          return {
            ...m,
            status: nextStatus,
            updatedAt: now,
            verification: {
              questions: m.verification?.questions ?? [],
              submittedAnswers: answers,
              attemptCount,
              maxAttempts: m.verification?.maxAttempts ?? 2,
              decision: evaluation.decision,
              confidence: evaluation.confidence,
              reasoning: evaluation.reasoning,
              updatedAt: now,
            },
            recovery:
              evaluation.decision === "verified"
                ? m.recovery ?? {
                    status: "awaiting_schedule" as const,
                    handoffMode: "venue_desk" as const,
                    meetingLocation:
                      "Student Union Information & Lost/Found Desk",
                    updatedAt: now,
                  }
                : m.recovery,
          };
        });

        const nextNotifications = [...prev.notifications];
        if (evaluation.decision === "verified") {
          nextNotifications.unshift({
            id: `notif-${Date.now().toString(36)}`,
            userId: CURRENT_USER.uid,
            type: "verification_passed",
            title: "Ownership Verified — Schedule Pickup",
            body: "Verification passed! Select your campus handoff desk and pickup window.",
            linkUrl: `/verify?match=${matchId}`,
            read: false,
            createdAt: now,
          });
        } else if (evaluation.decision === "needs_staff_review") {
          nextNotifications.unshift({
            id: `notif-${Date.now().toString(36)}`,
            userId: CURRENT_USER.uid,
            type: "verification_review",
            title: "Claim Escalated to Campus Staff",
            body: "Automated verification reached max attempts and has been queued for staff review.",
            linkUrl: `/verify?match=${matchId}`,
            read: false,
            createdAt: now,
          });
        }

        return {
          ...prev,
          matches: nextMatches,
          notifications: nextNotifications,
        };
      });

      return evaluation;
    },
    []
  );

  const scheduleRecovery = useCallback(
    async (
      matchId: string,
      plan: {
        handoffMode: "venue_desk" | "safe_meetup";
        meetingLocation: string;
        scheduledWindowLabel: string;
      }
    ) => {
      await new Promise((r) => setTimeout(r, 350));
      const code = `LFD-${Math.floor(100 + Math.random() * 900)}`;
      const now = new Date().toISOString();

      updateStore((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId
            ? {
                ...m,
                updatedAt: now,
                recovery: {
                  status: "scheduled",
                  handoffMode: plan.handoffMode,
                  meetingLocation: plan.meetingLocation,
                  scheduledWindowLabel: plan.scheduledWindowLabel,
                  handoffCode: code,
                  lostPartyConfirmed: false,
                  foundPartyConfirmed: false,
                  updatedAt: now,
                },
              }
            : m
        ),
        notifications: [
          {
            id: `notif-${Date.now().toString(36)}`,
            userId: CURRENT_USER.uid,
            type: "recovery_scheduled",
            title: `Pickup Scheduled (${code})`,
            body: `Handoff confirmed at ${plan.meetingLocation} for ${plan.scheduledWindowLabel}.`,
            linkUrl: `/verify?match=${matchId}`,
            read: false,
            createdAt: now,
          },
          ...prev.notifications,
        ],
      }));

      return { handoffCode: code };
    },
    []
  );

  const confirmOwnerReceipt = useCallback(async (matchId: string) => {
    await new Promise((r) => setTimeout(r, 200));
    const target = loadClientState().matches.find((m) => m.id === matchId);
    if (!target || !target.recovery) {
      return { ok: false, message: "No scheduled recovery found." };
    }
    if (target.recovery.status === "completed") {
      return { ok: false, message: "Recovery is already completed." };
    }

    const now = new Date().toISOString();
    const foundAlreadyConfirmed = Boolean(target.recovery.foundPartyConfirmed);

    updateStore((prev) => ({
      ...prev,
      matches: prev.matches.map((m) => {
        if (m.id !== matchId || !m.recovery) return m;
        return {
          ...m,
          status: foundAlreadyConfirmed ? "recovered" : m.status,
          updatedAt: now,
          recovery: {
            ...m.recovery,
            lostPartyConfirmed: true,
            status: foundAlreadyConfirmed ? "completed" : m.recovery.status,
            updatedAt: now,
          },
        };
      }),
      items: foundAlreadyConfirmed
        ? prev.items.map((item) =>
            item.id === target.lostItemId || item.id === target.foundItemId
              ? { ...item, status: "recovered", updatedAt: now }
              : item
          )
        : prev.items,
    }));

    return {
      ok: true,
      message: foundAlreadyConfirmed
        ? "Both parties confirmed! Item marked as recovered."
        : "Owner receipt confirmed. Waiting for finder/staff handoff code confirmation.",
    };
  }, []);

  const completeRecovery = useCallback(
    async (matchId: string, codeInput: string) => {
      await new Promise((r) => setTimeout(r, 250));
      const target = loadClientState().matches.find((m) => m.id === matchId);
      if (!target || !target.recovery?.handoffCode) {
        return { ok: false, message: "No scheduled recovery code found." };
      }

      if (target.recovery.status === "completed") {
        return { ok: false, message: "This recovery is already completed." };
      }

      if (
        codeInput.trim().toUpperCase() !==
        target.recovery.handoffCode.toUpperCase()
      ) {
        return {
          ok: false,
          message:
            "Handoff code mismatch. Verify the pass code presented by the claimant.",
        };
      }

      const now = new Date().toISOString();
      const ownerConfirmed = Boolean(target.recovery.lostPartyConfirmed);

      updateStore((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId
            ? {
                ...m,
                status: ownerConfirmed ? "recovered" : m.status,
                updatedAt: now,
                recovery: {
                  ...m.recovery!,
                  foundPartyConfirmed: true,
                  status: ownerConfirmed ? "completed" : m.recovery!.status,
                  updatedAt: now,
                },
              }
            : m
        ),
        items: ownerConfirmed
          ? prev.items.map((item) =>
              item.id === target.lostItemId || item.id === target.foundItemId
                ? { ...item, status: "recovered", updatedAt: now }
                : item
            )
          : prev.items,
        notifications: ownerConfirmed
          ? [
              {
                id: `notif-${Date.now().toString(36)}`,
                userId: CURRENT_USER.uid,
                type: "item_recovered",
                title: "Recovery Completed!",
                body: "Both parties confirmed handover. Lost and found records are now closed as recovered.",
                linkUrl: "/dashboard",
                read: false,
                createdAt: now,
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      }));

      return {
        ok: true,
        message: ownerConfirmed
          ? "Both parties confirmed! Item handoff complete and records marked as recovered."
          : "Finder/staff handoff verified. Waiting for owner receipt confirmation.",
      };
    },
    []
  );

  const markNotificationRead = useCallback((id: string) => {
    updateStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    updateStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const adminUpdateMatchDecision = useCallback(
    (matchId: string, decision: "verified" | "rejected") => {
      const now = new Date().toISOString();
      updateStore((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          return {
            ...m,
            status: decision,
            updatedAt: now,
            verification: m.verification
              ? {
                  ...m.verification,
                  decision,
                  confidence: decision === "verified" ? 100 : 0,
                  reasoning:
                    decision === "verified"
                      ? "Manually verified by campus Lost & Found staff after ID inspection."
                      : "Claim rejected by campus Lost & Found staff.",
                  updatedAt: now,
                }
              : undefined,
            recovery:
              decision === "verified"
                ? m.recovery ?? {
                    status: "awaiting_schedule",
                    handoffMode: "venue_desk",
                    meetingLocation:
                      "Student Union Information & Lost/Found Desk",
                    updatedAt: now,
                  }
                : undefined,
          };
        }),
      }));
    },
    []
  );

  const adminUpdateItemStatus = useCallback(
    (itemId: string, status: ItemStatus, flagReason?: string) => {
      const now = new Date().toISOString();
      updateStore((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status,
                updatedAt: now,
                suspiciousFlag:
                  status === "flagged"
                    ? {
                        flagged: true,
                        reason:
                          flagReason ??
                          "Flagged by campus moderator for verification review.",
                        flaggedAt: now,
                      }
                    : status === "open"
                      ? { flagged: false }
                      : item.suspiciousFlag,
              }
            : item
        ),
      }));
    },
    []
  );

  const archiveUserItem = useCallback((itemId: string) => {
    const now = new Date().toISOString();
    updateStore((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? { ...item, status: "archived", updatedAt: now }
          : item
      ),
    }));
  }, []);

  const resetDemoState = useCallback(() => {
    clientState = DEFAULT_STATE;
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    storeListeners.forEach((listener) => listener());
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      isHydrated,
      currentUser: { ...CURRENT_USER, role },
      setRole,
      items,
      matches,
      notifications,
      unreadCount,
      submitLostReport,
      submitFoundReport,
      submitVerificationAnswers,
      scheduleRecovery,
      confirmOwnerReceipt,
      completeRecovery,
      markNotificationRead,
      markAllNotificationsRead,
      adminUpdateMatchDecision,
      adminUpdateItemStatus,
      archiveUserItem,
      resetDemoState,
    }),
    [
      isHydrated,
      role,
      setRole,
      items,
      matches,
      notifications,
      unreadCount,
      submitLostReport,
      submitFoundReport,
      submitVerificationAnswers,
      scheduleRecovery,
      confirmOwnerReceipt,
      completeRecovery,
      markNotificationRead,
      markAllNotificationsRead,
      adminUpdateMatchDecision,
      adminUpdateItemStatus,
      archiveUserItem,
      resetDemoState,
    ]
  );

  return (
    <DetectiveContext.Provider value={value}>
      {children}
    </DetectiveContext.Provider>
  );
}

export function useDetective() {
  const ctx = useContext(DetectiveContext);
  if (!ctx) {
    throw new Error("useDetective must be used inside DetectiveProvider");
  }
  return ctx;
}
