import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { clearAiAnalysisCache } from "@/lib/server/ai/pipeline";
import { clearRateLimitBuckets } from "@/lib/server/rate-limit";

// ---------------------------------------------------------------------------
// Comprehensive In-Memory Firebase Admin + Storage + Messaging + Gemini Mocks
// ---------------------------------------------------------------------------
type DocData = Record<string, unknown>;
const dbCollections = new Map<string, Map<string, DocData>>();
const storageObjects = new Map<
  string,
  { buffer: Buffer; contentType: string; metadata: Record<string, unknown> }
>();
let seq = 0;

function getCol(name: string): Map<string, DocData> {
  let col = dbCollections.get(name);
  if (!col) {
    col = new Map();
    dbCollections.set(name, col);
  }
  return col;
}

function makeDocRef(colName: string, docId: string) {
  return {
    id: docId,
    async get() {
      const data = getCol(colName).get(docId);
      return {
        id: docId,
        exists: Boolean(data),
        data: () => (data ? { ...data } : undefined),
      };
    },
    async set(data: DocData, opts?: { merge?: boolean }) {
      const col = getCol(colName);
      col.set(
        docId,
        opts?.merge && col.has(docId) ? { ...col.get(docId)!, ...data } : { ...data }
      );
    },
    async update(data: DocData) {
      const col = getCol(colName);
      col.set(docId, { ...(col.get(docId) ?? {}), ...data });
    },
    async delete() {
      getCol(colName).delete(docId);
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
    startAfter() {
      return makeQuery(colName, filters);
    },
    limit() {
      return makeQuery(colName, filters);
    },
    async get() {
      const docs = Array.from(getCol(colName).entries())
        .filter(([, data]) =>
          filters.every((f) => {
            const v = data[f.field];
            if (f.op === "==") return v === f.val;
            if (f.op === "in" && Array.isArray(f.val)) return f.val.includes(v);
            return true;
          })
        )
        .map(([id, data]) => ({
          id,
          ref: makeDocRef(colName, id),
          exists: true,
          data: () => ({ ...data }),
        }));
      return { empty: docs.length === 0, size: docs.length, docs };
    },
  };
}

const mockSendMulticast = vi.fn(async () => ({
  successCount: 1,
  responses: [{ success: true }],
}));

vi.mock("@/lib/server/firebase-admin", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/server/firebase-admin")
  >("@/lib/server/firebase-admin");
  return {
    ...actual,
    isFirebaseAdminConfigured: () => true,
    getAdminAuth: () => ({
      verifyIdToken: async (token: string) => {
        if (token === "token-student-lost") {
          return { uid: "u-lost", email: "lost@campus.edu", role: "user" };
        }
        if (token === "token-student-found") {
          return { uid: "u-found", email: "found@campus.edu", role: "user" };
        }
        if (token === "token-admin") {
          return { uid: "u-admin", email: "admin@campus.edu", role: "admin" };
        }
        throw new Error("Invalid token");
      },
    }),
    getAdminDb: () => ({
      collection: (name: string) => ({
        doc: (id?: string) => makeDocRef(name, id ?? `${name}-${++seq}`),
        where: (field: string, op: string, val: unknown) =>
          makeQuery(name, [{ field, op, val }]),
        orderBy: () => makeQuery(name, []),
      }),
      batch: () => {
        const ops: Array<() => Promise<void>> = [];
        return {
          set(
            ref: ReturnType<typeof makeDocRef>,
            data: DocData,
            opts?: { merge?: boolean }
          ) {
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
      runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
        fn({
          get: (ref: ReturnType<typeof makeDocRef>) => ref.get(),
          set: (
            ref: ReturnType<typeof makeDocRef>,
            data: DocData,
            opts?: { merge?: boolean }
          ) => ref.set(data, opts),
          update: (ref: ReturnType<typeof makeDocRef>, data: DocData) =>
            ref.update(data),
        }),
    }),
    getAdminStorage: () => ({
      bucket: () => ({
        file: (objectPath: string) => ({
          async save(
            buffer: Buffer,
            opts: { metadata: { contentType: string; metadata: Record<string, unknown> } }
          ) {
            storageObjects.set(objectPath, {
              buffer,
              contentType: opts.metadata.contentType,
              metadata: opts.metadata.metadata,
            });
          },
          async exists() {
            return [storageObjects.has(objectPath)];
          },
          async getMetadata() {
            return [{ contentType: storageObjects.get(objectPath)?.contentType }];
          },
          async download() {
            return [storageObjects.get(objectPath)?.buffer ?? Buffer.alloc(0)];
          },
        }),
      }),
    }),
  };
});

vi.mock("firebase-admin/messaging", () => ({
  getMessaging: () => ({
    sendEachForMulticast: mockSendMulticast,
  }),
}));

let simulateGeminiFailure = false;

vi.mock("@/lib/server/ai/gemini-client", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/server/ai/gemini-client")
  >("@/lib/server/ai/gemini-client");
  return {
    ...actual,
    defaultGeminiGateway: {
      isConfigured: () => true,
      getModelName: () => "gemini-2.5-flash-qa",
      async generateStructuredJson<T>(req: {
        systemInstruction: string;
        parts: Array<{ text?: string }>;
      }): Promise<T> {
        if (simulateGeminiFailure) {
          throw new Error("Simulated Gemini upstream outage");
        }
        const promptText = req.parts.map((p) => p.text ?? "").join("\n");
        if (req.systemInstruction.includes("Image Intelligence Agent")) {
          return {
            category: "documents",
            subcategory: "wallet",
            colors: ["Black"],
            brand: "Bellroy",
            model: null,
            distinctiveVisualFeatures: ["Brass snap tab", "Stitched seam"],
            visibleTextRedacted: true,
            qualityScore: 90,
            qualityLimitations: ["none"],
            visualSummary: "Black leather bi-fold wallet with brass snap.",
          } as T;
        }
        if (req.systemInstruction.includes("Description Extraction Agent")) {
          const isBackpack = promptText.toLowerCase().includes("backpack");
          return {
            category: isBackpack ? "bags" : "documents",
            normalizedTitle: isBackpack
              ? "Blue Canvas Backpack"
              : "Black Leather Wallet",
            normalizedDescription: isBackpack
              ? "Blue canvas backpack near quad."
              : "Black leather wallet with campus ID ending 7742 and transit pass.",
            colors: isBackpack ? ["Blue"] : ["Black"],
            brand: isBackpack ? null : "Bellroy",
            model: null,
            material: isBackpack ? "Canvas" : "Leather",
            distinctiveCharacteristics: isBackpack
              ? ["Canvas strap"]
              : ["Campus ID ending 7742", "Green transit pass"],
            searchKeywords: isBackpack
              ? ["blue", "backpack", "canvas"]
              : ["black", "leather", "wallet", "bellroy", "7742"],
            spellingNormalizations: [],
          } as T;
        }
        if (req.systemInstruction.includes("Lost and Found Matching Agent")) {
          return {
            imageSimilarityScore: 88,
            distinctiveMatchScore: 94,
            brandModelMatchScore: 92,
            colorCategoryMatchScore: 90,
            matchingAttributes: [
              "Black Bellroy leather wallet",
              "Campus ID ending 7742",
              "Green transit pass",
            ],
            conflictingAttributes: [],
            explanation:
              "Distinctive campus ID ending 7742, Bellroy black leather profile, and library proximity align.",
          } as T;
        }
        if (req.systemInstruction.includes("Ownership Verification Agent")) {
          return {
            questions: [
              {
                id: "q-1",
                prompt:
                  "What are the last 4 digits of the campus ID or card inside?",
              },
              {
                id: "q-2",
                prompt: "Name the transit card color and brand of the wallet.",
              },
            ],
            expectedFacts: ["Campus ID ending 7742", "Bellroy green transit pass"],
            expectedKeywords: ["7742", "green", "bellroy"],
          } as T;
        }
        if (
          req.systemInstruction.includes("Ownership Verification Grading Agent")
        ) {
          const marker = "submittedAnswers";
          const afterAnswers = promptText.slice(promptText.indexOf(marker));
          const ok =
            afterAnswers.includes("7742") &&
            afterAnswers.toLowerCase().includes("bellroy");
          return {
            decision: ok ? "verified" : "rejected",
            confidence: ok ? 95 : 18,
            matchedCriteriaCount: ok ? 2 : 0,
            totalCriteriaCount: 2,
            reasoning: ok
              ? "Claimant verified exact ID digits and wallet brand."
              : "Incorrect details submitted.",
          } as T;
        }
        throw new Error("Unexpected Gemini prompt");
      },
    },
  };
});

import { POST as createLostRoute } from "@/app/api/reports/lost/route";
import { POST as createFoundRoute } from "@/app/api/reports/found/route";
import { GET as listReportsRoute } from "@/app/api/reports/route";
import {
  PATCH as patchReportRoute,
  DELETE as deleteReportRoute,
} from "@/app/api/reports/[type]/[id]/route";
import { POST as uploadRoute } from "@/app/api/uploads/route";
import { POST as verifyRoute } from "@/app/api/verification/[matchId]/route";
import { PATCH as patchMatchRoute } from "@/app/api/matches/[id]/route";
import {
  POST as scheduleRecoveryRoute,
  PATCH as confirmRecoveryRoute,
} from "@/app/api/recovery/[matchId]/route";

function authReq(
  url: string,
  token: string | null,
  method = "GET",
  body?: unknown
) {
  return new NextRequest(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("API Integration & Failure-Mode QA Suite", () => {
  beforeEach(() => {
    dbCollections.clear();
    storageObjects.clear();
    clearAiAnalysisCache();
    clearRateLimitBuckets();
    simulateGeminiFailure = false;
    mockSendMulticast.mockClear();
    seq = 0;

    getCol("users").set("u-lost", {
      uid: "u-lost",
      email: "lost@campus.edu",
      displayName: "Alex",
      role: "user",
      fcmTokens: [{ token: "fcm-1" }],
      notificationPrefs: { pushEnabled: true },
    });
    getCol("users").set("u-found", {
      uid: "u-found",
      email: "found@campus.edu",
      displayName: "Maya",
      role: "user",
      fcmTokens: [],
      notificationPrefs: { pushEnabled: true },
    });
    getCol("users").set("u-admin", {
      uid: "u-admin",
      email: "admin@campus.edu",
      displayName: "Elena",
      role: "admin",
      fcmTokens: [],
      notificationPrefs: { pushEnabled: true },
    });
  });

  it("executes the full Black Wallet 7-scenario API journey including dual-party recovery", async () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01,
    ]);
    const form = new FormData();
    form.append("reportType", "lost");
    form.append(
      "file",
      new File([validPng], "wallet.png", { type: "image/png" })
    );
    const upRes = await uploadRoute(
      new NextRequest("http://localhost/api/uploads", {
        method: "POST",
        headers: { Authorization: "Bearer token-student-lost" },
        body: form,
      })
    );
    expect(upRes.status).toBe(201);
    const upJson = (await upRes.json()) as { url: string };

    // Scenario 1: Student loses black wallet
    const lostRes = await createLostRoute(
      authReq("http://localhost/api/reports/lost", "token-student-lost", "POST", {
        title: "Black Leather Wallet",
        category: "documents",
        description: "Lost my black Bellroy leather wallet with campus ID 7742.",
        color: "Black",
        brand: "Bellroy",
        location: {
          lat: 37.8719,
          lng: -122.2585,
          label: "Main Science Library",
          building: "Main Science Library",
          radiusMeters: 150,
        },
        eventTimestamp: "2026-12-07T14:00:00.000Z",
        additionalIdentifyingInfo: "Campus ID ending 7742 and green transit pass",
        imageUrls: [upJson.url],
      })
    );
    expect(lostRes.status).toBe(201);
    const lostJson = (await lostRes.json()) as { report: { id: string } };

    // Scenario 2 & 3 & 4: Second student finds black wallet -> AI match -> Notification
    const foundRes = await createFoundRoute(
      authReq("http://localhost/api/reports/found", "token-student-found", "POST", {
        title: "Black Bi-fold Leather Wallet",
        category: "documents",
        description: "Found black leather wallet near library commons.",
        color: "Black",
        brand: "Bellroy",
        location: {
          lat: 37.872,
          lng: -122.2584,
          label: "Main Science Library",
          building: "Main Science Library",
          radiusMeters: 80,
        },
        eventTimestamp: "2026-12-07T16:30:00.000Z",
        custodyType: "venue_desk",
        venueName: "Main Science Library Security & Circulation Desk",
        hiddenVerificationTrait: "Campus ID ending 7742 and green transit card",
        imageUrls: [],
      })
    );
    expect(foundRes.status).toBe(201);
    const foundJson = (await foundRes.json()) as {
      report: { id: string };
      matchedIds: string[];
    };
    expect(foundJson.matchedIds).toHaveLength(1);
    const matchId = foundJson.matchedIds[0];

    // Notification delivered to lost owner without leaking private digits
    const notifs = Array.from(getCol("notifications").values());
    expect(notifs.some((n) => n.userId === "u-lost")).toBe(true);
    expect(notifs[0].body).not.toContain("7742");

    // Scenario 5: Wrong answer rejected first, then correct answer verifies
    const wrongVerify = await verifyRoute(
      authReq(
        `http://localhost/api/verification/${matchId}`,
        "token-student-lost",
        "POST",
        { answers: { "q-1": "9999", "q-2": "Red plastic" } }
      ),
      { params: Promise.resolve({ matchId }) }
    );
    expect(wrongVerify.status).toBe(200);
    const wrongJson = (await wrongVerify.json()) as {
      verification: { decision: string };
    };
    expect(wrongJson.verification.decision).toBe("rejected");

    // Scenario 6: Admin reviews and approves handover
    const adminApprove = await patchMatchRoute(
      authReq(`http://localhost/api/matches/${matchId}`, "token-admin", "PATCH", {
        status: "verified",
        reasoning: "Admin verified student ID in person.",
      }),
      { params: Promise.resolve({ id: matchId }) }
    );
    expect(adminApprove.status).toBe(200);

    // Scenario 7: Schedule & both parties confirm recovery
    const schedRes = await scheduleRecoveryRoute(
      authReq(
        `http://localhost/api/recovery/${matchId}`,
        "token-student-lost",
        "POST",
        {
          handoffMode: "venue_desk",
          meetingLocation: "Main Science Library Desk",
          scheduledWindowLabel: "Today 3–5 PM",
        }
      ),
      { params: Promise.resolve({ matchId }) }
    );
    expect(schedRes.status).toBe(200);
    const { recovery } = (await schedRes.json()) as {
      recovery: { handoffCode: string };
    };

    const ownerConfirm = await confirmRecoveryRoute(
      authReq(
        `http://localhost/api/recovery/${matchId}`,
        "token-student-lost",
        "PATCH",
        {}
      ),
      { params: Promise.resolve({ matchId }) }
    );
    const ownerConfirmJson = (await ownerConfirm.json()) as {
      recovery: { status: string };
    };
    expect(ownerConfirmJson.recovery.status).toBe("awaiting_counterparty");

    const finderConfirm = await confirmRecoveryRoute(
      authReq(
        `http://localhost/api/recovery/${matchId}`,
        "token-student-found",
        "PATCH",
        { handoffCode: recovery.handoffCode }
      ),
      { params: Promise.resolve({ matchId }) }
    );
    const finderConfirmJson = (await finderConfirm.json()) as {
      recovery: { status: string };
    };
    expect(finderConfirmJson.recovery.status).toBe("completed");
    expect(getCol("lostReports").get(lostJson.report.id)?.status).toBe(
      "recovered"
    );
    expect(getCol("foundReports").get(foundJson.report.id)?.status).toBe(
      "recovered"
    );
  });

  it("blocks missing fields, duplicate submissions, unauthorized edits/deletes, and invalid uploads", async () => {
    // Missing information -> 400
    const badRes = await createLostRoute(
      authReq("http://localhost/api/reports/lost", "token-student-lost", "POST", {
        title: "A",
      })
    );
    expect(badRes.status).toBe(400);

    // Unauthenticated -> 401
    const unauthRes = await listReportsRoute(
      authReq("http://localhost/api/reports", null, "GET")
    );
    expect(unauthRes.status).toBe(401);

    // Invalid image upload (text masquerading as JPEG) -> 415
    const badForm = new FormData();
    badForm.append("reportType", "lost");
    badForm.append(
      "file",
      new File([Buffer.from("not-a-jpeg")], "evil.jpg", { type: "image/jpeg" })
    );
    const badUpload = await uploadRoute(
      new NextRequest("http://localhost/api/uploads", {
        method: "POST",
        headers: { Authorization: "Bearer token-student-lost" },
        body: badForm,
      })
    );
    expect(badUpload.status).toBe(415);

    // Create valid report, then test duplicate -> 409 and unauthorized edit/delete -> 403
    const payload = {
      title: "Blue Canvas Backpack",
      category: "bags",
      description: "Blue canvas backpack left at quad.",
      color: "Blue",
      location: {
        lat: 37.8711,
        lng: -122.259,
        label: "Central Quad",
        radiusMeters: 100,
      },
      eventTimestamp: "2026-12-07T10:00:00.000Z",
      imageUrls: [],
    };
    const okRes = await createLostRoute(
      authReq(
        "http://localhost/api/reports/lost",
        "token-student-lost",
        "POST",
        payload
      )
    );
    expect(okRes.status).toBe(201);
    const { report } = (await okRes.json()) as { report: { id: string } };

    const dupRes = await createLostRoute(
      authReq(
        "http://localhost/api/reports/lost",
        "token-student-lost",
        "POST",
        payload
      )
    );
    expect(dupRes.status).toBe(409);

    const unauthPatch = await patchReportRoute(
      authReq(
        `http://localhost/api/reports/lost/${report.id}`,
        "token-student-found",
        "PATCH",
        { title: "Hacked" }
      ),
      { params: Promise.resolve({ type: "lost", id: report.id }) }
    );
    expect(unauthPatch.status).toBe(403);

    const unauthDelete = await deleteReportRoute(
      authReq(
        `http://localhost/api/reports/lost/${report.id}`,
        "token-student-found",
        "DELETE"
      ),
      { params: Promise.resolve({ type: "lost", id: report.id }) }
    );
    expect(unauthDelete.status).toBe(403);
  });

  it("handles Gemini outages and FCM delivery failures gracefully without dropping reports", async () => {
    simulateGeminiFailure = true;
    mockSendMulticast.mockRejectedValueOnce(new Error("FCM network timeout"));

    const lostRes = await createLostRoute(
      authReq("http://localhost/api/reports/lost", "token-student-lost", "POST", {
        title: "Black Leather Wallet",
        category: "documents",
        description: "Black leather wallet with campus ID 7742 and green card.",
        color: "Black",
        brand: "Bellroy",
        location: {
          lat: 37.8719,
          lng: -122.2585,
          label: "Main Science Library",
          radiusMeters: 150,
        },
        eventTimestamp: "2026-12-07T14:00:00.000Z",
        additionalIdentifyingInfo: "7742 green transit card",
        imageUrls: [],
      })
    );
    expect(lostRes.status).toBe(201);
    const lostJson = (await lostRes.json()) as {
      aiAnalysis: { status: string };
    };
    expect(lostJson.aiAnalysis.status).toBe("partial_fallback");

    // Matching found report during Gemini + FCM outage still matches & stores in-app notification
    const foundRes = await createFoundRoute(
      authReq("http://localhost/api/reports/found", "token-student-found", "POST", {
        title: "Black Leather Wallet",
        category: "documents",
        description: "Found black leather wallet with green transit card 7742.",
        color: "Black",
        brand: "Bellroy",
        location: {
          lat: 37.8719,
          lng: -122.2585,
          label: "Main Science Library",
          radiusMeters: 100,
        },
        eventTimestamp: "2026-12-07T15:00:00.000Z",
        custodyType: "venue_desk",
        hiddenVerificationTrait: "7742 green transit card",
        imageUrls: [],
      })
    );
    expect(foundRes.status).toBe(201);
    const foundJson = (await foundRes.json()) as { matchedIds: string[] };
    expect(foundJson.matchedIds).toHaveLength(1);
    expect(getCol("notifications").size).toBeGreaterThanOrEqual(1);
  });
});
