import { beforeEach, describe, expect, it, vi } from "vitest";
import { Timestamp } from "firebase-admin/firestore";
import type {
  GeminiGateway,
  GeminiStructuredRequest,
} from "@/lib/server/ai/gemini-client";
import {
  evaluateVerificationSubmission,
  generateVerificationChallenge,
} from "@/lib/server/ai/verification-agent";

// ---------------------------------------------------------------------------
// In-memory Firestore & Messaging mock to run full multi-agent orchestrator
// workflows end-to-end without hardcoded agent collaboration responses.
// ---------------------------------------------------------------------------
type DocData = Record<string, unknown>;
const collections = new Map<string, Map<string, DocData>>();
let autoIdSeq = 0;

function getCollectionMap(name: string): Map<string, DocData> {
  let map = collections.get(name);
  if (!map) {
    map = new Map();
    collections.set(name, map);
  }
  return map;
}

function makeDocRef(colName: string, docId: string) {
  return {
    id: docId,
    path: `${colName}/${docId}`,
    async get() {
      const data = getCollectionMap(colName).get(docId);
      return {
        id: docId,
        exists: Boolean(data),
        data: () => (data ? { ...data } : undefined),
      };
    },
    async set(data: DocData, opts?: { merge?: boolean }) {
      const col = getCollectionMap(colName);
      if (opts?.merge && col.has(docId)) {
        col.set(docId, { ...col.get(docId)!, ...data });
      } else {
        col.set(docId, { ...data });
      }
    },
    async update(data: DocData) {
      const col = getCollectionMap(colName);
      const prev = col.get(docId) ?? {};
      col.set(docId, { ...prev, ...data });
    },
  };
}

function makeQuery(
  colName: string,
  filters: Array<{ field: string; op: string; val: unknown }> = []
) {
  return {
    where(field: string, op: string, val: unknown) {
      return makeQuery(colName, [...filters, { field, op, val }]);
    },
    orderBy() {
      return makeQuery(colName, filters);
    },
    limit() {
      return makeQuery(colName, filters);
    },
    async get() {
      const col = getCollectionMap(colName);
      const docs = Array.from(col.entries())
        .filter(([, data]) =>
          filters.every((f) => {
            const v = data[f.field];
            if (f.op === "==") return v === f.val;
            if (f.op === "in" && Array.isArray(f.val)) {
              return f.val.includes(v);
            }
            return true;
          })
        )
        .map(([id, data]) => ({
          id,
          exists: true,
          data: () => ({ ...data }),
        }));
      return {
        empty: docs.length === 0,
        size: docs.length,
        docs,
      };
    },
  };
}

const mockDb = {
  collection(name: string) {
    return {
      doc(id?: string) {
        const docId = id ?? `auto-${++autoIdSeq}`;
        return makeDocRef(name, docId);
      },
      where(field: string, op: string, val: unknown) {
        return makeQuery(name, [{ field, op, val }]);
      },
    };
  },
  batch() {
    const ops: Array<() => Promise<void>> = [];
    return {
      set(ref: ReturnType<typeof makeDocRef>, data: DocData, opts?: { merge?: boolean }) {
        ops.push(() => ref.set(data, opts));
      },
      update(ref: ReturnType<typeof makeDocRef>, data: DocData) {
        ops.push(() => ref.update(data));
      },
      async commit() {
        for (const op of ops) await op();
      },
    };
  },
  async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const tx = {
      get: (ref: ReturnType<typeof makeDocRef>) => ref.get(),
      set: (ref: ReturnType<typeof makeDocRef>, data: DocData, opts?: { merge?: boolean }) =>
        ref.set(data, opts),
      update: (ref: ReturnType<typeof makeDocRef>, data: DocData) =>
        ref.update(data),
    };
    return fn(tx);
  },
};

vi.mock("@/lib/server/firebase-admin", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/server/firebase-admin")
  >("@/lib/server/firebase-admin");
  return {
    ...actual,
    isFirebaseAdminConfigured: () => true,
    getAdminDb: () => mockDb,
  };
});

vi.mock("firebase-admin/messaging", () => ({
  getMessaging: () => ({
    sendEachForMulticast: async () => ({
      successCount: 1,
      responses: [{ success: true }],
    }),
  }),
}));

import { DetectiveOrchestrator } from "@/lib/server/ai/orchestrator";
import { runNotificationAgent } from "@/lib/server/ai/notification-agent";

function createTestGateway(): GeminiGateway {
  return {
    isConfigured: () => true,
    getModelName: () => "gemini-2.5-flash-workflow-test",
    async generateStructuredJson<T>(req: GeminiStructuredRequest): Promise<T> {
      const promptText = req.parts.map((p) => p.text ?? "").join("\n");

      if (req.systemInstruction.includes("Description Extraction Agent")) {
        return {
          category: "accessories",
          normalizedTitle: "Navy Hydro Flask 32oz Bottle",
          normalizedDescription:
            "Matte navy insulated bottle left near Main Science Library window.",
          colors: ["Navy Blue"],
          brand: "Hydro Flask",
          model: "32oz",
          material: "Stainless Steel",
          distinctiveCharacteristics: [
            "Redwood National Park sticker",
            "Scratched initials A.R.",
          ],
          searchKeywords: ["hydro", "flask", "navy", "redwood"],
          spellingNormalizations: [],
        } as T;
      }

      if (req.systemInstruction.includes("Lost and Found Matching Agent")) {
        return {
          imageSimilarityScore: 90,
          distinctiveMatchScore: 95,
          brandModelMatchScore: 95,
          colorCategoryMatchScore: 92,
          matchingAttributes: [
            "Redwood National Park sticker",
            "Hydro Flask 32oz navy bottle",
          ],
          conflictingAttributes: [],
          explanation:
            "Distinctive Redwood decal, Hydro Flask brand, and campus pin align strongly.",
        } as T;
      }

      if (
        req.systemInstruction.includes("Ownership Verification Agent")
      ) {
        return {
          questions: [
            {
              id: "q-1",
              prompt:
                "Describe any park sticker or decal placed near the base of the bottle.",
              hint: "Mention the park name.",
            },
            {
              id: "q-2",
              prompt:
                "What personal initials or markings are scratched on the bottom?",
            },
          ],
          expectedFacts: [
            "Redwood National Park sticker",
            "Scratched initials A.R.",
          ],
          expectedKeywords: ["redwood", "a.r"],
        } as T;
      }

      if (
        req.systemInstruction.includes("Ownership Verification Grading Agent")
      ) {
        const afterAnswers = promptText.slice(
          promptText.indexOf("submittedAnswers")
        );
        const lower = afterAnswers.toLowerCase();
        const hasProof = lower.includes("redwood") && lower.includes("a.r");
        return {
          decision: hasProof ? "verified" : "rejected",
          confidence: hasProof ? 94 : 20,
          matchedCriteriaCount: hasProof ? 2 : 0,
          totalCriteriaCount: 2,
          reasoning: hasProof
            ? "Claimant correctly identified both the Redwood sticker and A.R. engraving."
            : "Claimant did not provide matching private details.",
        } as T;
      }

      throw new Error("Unexpected Gemini instruction in test");
    },
  };
}

describe("Verification Agent Security Rules", () => {
  it("never leaks expected keywords inside generated challenge questions", async () => {
    const leakyGateway: GeminiGateway = {
      isConfigured: () => true,
      getModelName: () => "test",
      async generateStructuredJson<T>(): Promise<T> {
        return {
          questions: [
            {
              id: "q-1",
              prompt: "Besides the Redwood sticker, what else is on it?",
            },
            {
              id: "q-2",
              prompt: "Where did you lose it?",
            },
          ],
          expectedFacts: ["Redwood sticker"],
          expectedKeywords: ["redwood"],
        } as T;
      },
    };

    const challenge = await generateVerificationChallenge(
      {
        category: "accessories",
        title: "Water Bottle",
        hiddenVerificationTrait: "Redwood National Park sticker",
      },
      leakyGateway
    );

    expect(
      challenge.questions.some((q) =>
        q.prompt.toLowerCase().includes("redwood")
      )
    ).toBe(false);
  });

  it("never approves ownership based only on a high AI match score when answers are wrong", async () => {
    const gateway = createTestGateway();
    const res = await evaluateVerificationSubmission(
      {
        questions: [{ id: "q-1", prompt: "Describe the sticker." }],
        expectedFacts: ["Redwood National Park sticker"],
        expectedKeywords: ["redwood", "a.r"],
        submittedAnswers: { "q-1": "It is a blue bottle" },
        attemptCountAfterSubmit: 1,
        maxAttempts: 2,
        matchConfidenceScore: 99,
      },
      gateway
    );

    expect(res.decision).toBe("rejected");
  });

  it("forces human staff review for suspicious cases even if answers match", async () => {
    const gateway = createTestGateway();
    const res = await evaluateVerificationSubmission(
      {
        questions: [{ id: "q-1", prompt: "Describe the sticker." }],
        expectedFacts: ["Redwood National Park sticker"],
        expectedKeywords: ["redwood", "a.r"],
        submittedAnswers: { "q-1": "Redwood sticker and A.R." },
        attemptCountAfterSubmit: 1,
        maxAttempts: 2,
        isSuspiciousCase: true,
        matchConfidenceScore: 95,
      },
      gateway
    );

    expect(res.decision).toBe("needs_staff_review");
    expect(res.requiresHumanReview).toBe(true);
  });
});

describe("Detective Orchestrator End-to-End Multi-Agent Workflow", () => {
  beforeEach(() => {
    collections.clear();
    autoIdSeq = 0;

    getCollectionMap("users").set("user-lost", {
      uid: "user-lost",
      email: "owner.private@campus.edu",
      displayName: "Alex",
      role: "user",
      fcmTokens: [{ token: "fcm-token-1" }],
      notificationPrefs: { pushEnabled: true },
    });

    getCollectionMap("users").set("user-found", {
      uid: "user-found",
      email: "finder.private@campus.edu",
      displayName: "Maya",
      role: "user",
      fcmTokens: [],
      notificationPrefs: { pushEnabled: true },
    });

    getCollectionMap("foundReports").set("found-201", {
      id: "found-201",
      type: "found",
      reporterId: "user-found",
      reporterName: "Maya",
      reporterEmail: "finder.private@campus.edu",
      status: "open",
      title: "Dark Blue Metal Bottle",
      category: "accessories",
      description: "Found dark blue bottle on 2nd floor table.",
      color: "Dark Blue",
      brand: "Hydro Flask",
      attributes: { colors: ["Dark Blue"], brand: "Hydro Flask" },
      imageUrls: [],
      location: {
        lat: 37.872,
        lng: -122.2583,
        label: "Main Science Library — 2nd Floor",
        building: "Main Science Library",
        radiusMeters: 80,
      },
      eventTimestamp: Timestamp.fromDate(new Date("2026-12-07T17:00:00.000Z")),
      hiddenVerificationTrait: "Redwood National Park sticker and initials A.R.",
      isDemo: false,
    });

    getCollectionMap("lostReports").set("lost-101", {
      id: "lost-101",
      type: "lost",
      reporterId: "user-lost",
      reporterName: "Alex",
      reporterEmail: "owner.private@campus.edu",
      status: "open",
      title: "Navy Hydro Flask 32oz",
      category: "accessories",
      description: "Lost navy Hydro Flask near library window.",
      color: "Navy Blue",
      brand: "Hydro Flask",
      attributes: { colors: ["Navy Blue"], brand: "Hydro Flask" },
      imageUrls: [],
      location: {
        lat: 37.8719,
        lng: -122.2585,
        label: "Main Science Library — 2nd Floor",
        building: "Main Science Library",
        radiusMeters: 150,
      },
      eventTimestamp: Timestamp.fromDate(new Date("2026-12-07T14:00:00.000Z")),
      additionalIdentifyingInfo: "Redwood sticker and A.R. initials",
      isDemo: false,
    });
  });

  it("coordinates all 6 agents from submission through dual-party confirmed recovery", async () => {
    const gateway = createTestGateway();

    // 1. Report submission -> Image/Description -> Matching -> Ranking -> Notification -> Verification Challenge
    const sub = await DetectiveOrchestrator.orchestrateReportSubmission(
      {
        reportId: "lost-101",
        reportType: "lost",
        actorUid: "user-lost",
      },
      gateway
    );

    expect(sub.state).toBe("awaiting_verification");
    expect(sub.rankedMatches).toHaveLength(1);
    const matchId = "lost-101_found-201";

    // Notification must not expose hidden traits or personal email/contact info
    const notifs = Array.from(getCollectionMap("notifications").values());
    expect(notifs).toHaveLength(1);
    expect(notifs[0].body).not.toContain("Redwood");
    expect(notifs[0].body).not.toContain("finder.private@campus.edu");

    // 2. Duplicate notification prevention
    const dupNotif = await runNotificationAgent({
      userId: "user-lost",
      eventType: "match_found",
      matchId,
      safeItemLabel: "accessories",
      linkUrl: `/matches?match=${matchId}`,
    });
    expect(dupNotif.deduplicated).toBe(true);
    expect(dupNotif.dispatched).toBe(false);

    // 3. Verification answers submitted -> Recovery initialized
    const evalRes =
      await DetectiveOrchestrator.orchestrateVerificationSubmission(
        {
          matchId,
          actorUid: "user-lost",
          actorIsStaff: false,
          answers: {
            "q-1": "Redwood National Park sticker",
            "q-2": "Initials A.R.",
          },
        },
        gateway
      );
    expect(evalRes.decision).toBe("verified");

    // 4. Recovery scheduled -> generates handoff code
    const scheduled = await DetectiveOrchestrator.orchestrateRecoverySchedule({
      matchId,
      actorUid: "user-lost",
      actorIsStaff: false,
      handoffMode: "venue_desk",
      meetingLocation: "Main Science Library Desk",
      scheduledWindowLabel: "Today 3-5 PM",
    });
    expect(scheduled.handoffCode).toMatch(/^LFD-/);

    // 5. Dual-party recovery confirmation: first party waits, second party closes loop
    const firstConfirm =
      await DetectiveOrchestrator.orchestrateRecoveryConfirmation({
        matchId,
        actorUid: "user-lost",
        actorIsStaff: false,
      });
    expect(firstConfirm.status).toBe("awaiting_counterparty");
    expect(getCollectionMap("lostReports").get("lost-101")?.status).toBe(
      "matched"
    );

    const secondConfirm =
      await DetectiveOrchestrator.orchestrateRecoveryConfirmation({
        matchId,
        actorUid: "user-found",
        actorIsStaff: false,
        handoffCode: scheduled.handoffCode,
      });
    expect(secondConfirm.status).toBe("completed");
    expect(getCollectionMap("lostReports").get("lost-101")?.status).toBe(
      "recovered"
    );
    expect(getCollectionMap("foundReports").get("found-201")?.status).toBe(
      "recovered"
    );
    expect(getCollectionMap("agentWorkflows").get("lost-101")?.state).toBe(
      "recovered"
    );

    // 6. Repeated recovery prevention
    await expect(
      DetectiveOrchestrator.orchestrateRecoveryConfirmation({
        matchId,
        actorUid: "user-found",
        actorIsStaff: false,
        handoffCode: scheduled.handoffCode,
      })
    ).rejects.toThrow(/Repeated recovery prevented/);

    // 7. Audit logs recorded across all stages
    const logs = Array.from(getCollectionMap("agentAuditLogs").values());
    expect(logs.length).toBeGreaterThanOrEqual(6);
  });

  it("supports failure recovery when an interrupted workflow is resumed", async () => {
    getCollectionMap("agentWorkflows").set("lost-101", {
      id: "lost-101",
      reportId: "lost-101",
      reportType: "lost",
      reporterId: "user-lost",
      state: "failed",
      failedStage: "matching_candidates",
      lastError: "Transient outage",
      retryCount: 0,
      rankedMatchIds: [],
      steps: [],
      isDemo: false,
    });

    const recovered = await DetectiveOrchestrator.recoverFailedWorkflow(
      "lost-101",
      "user-lost",
      createTestGateway()
    );

    expect(recovered.state).toBe("awaiting_verification");
    expect(getCollectionMap("agentWorkflows").get("lost-101")?.retryCount).toBe(
      1
    );
  });
});
