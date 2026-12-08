import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { validateImageSignature } from "@/lib/server/validation";
import {
  sanitizeReportForViewer,
  sanitizeUserProfile,
} from "@/lib/server/security";
import {
  calculateProximityWithGoogleMaps,
  geocodeAddressWithGoogleMaps,
  haversineDistanceMeters,
  obfuscateApproximateLocation,
} from "@/lib/server/maps";

// ---------------------------------------------------------------------------
// Mocks for Firebase Admin Auth, Firestore, and FCM Messaging
// ---------------------------------------------------------------------------
const mockUsersStore = new Map<string, Record<string, unknown>>();
const mockNotificationsStore = new Map<string, Record<string, unknown>>();
const mockSendMulticast = vi.fn();
const mockVerifyIdToken = vi.fn();

vi.mock("@/lib/server/firebase-admin", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/server/firebase-admin")
  >("@/lib/server/firebase-admin");

  return {
    ...actual,
    isFirebaseAdminConfigured: () => true,
    getAdminAuth: () => ({
      verifyIdToken: mockVerifyIdToken,
    }),
    getAdminDb: () => ({
      collection: (name: string) => ({
        doc: (id?: string) => {
          const docId = id ?? `notif-${mockNotificationsStore.size + 1}`;
          return {
            id: docId,
            async get() {
              const store =
                name === "users" ? mockUsersStore : mockNotificationsStore;
              const data = store.get(docId);
              return {
                id: docId,
                exists: Boolean(data),
                data: () => (data ? { ...data } : undefined),
              };
            },
            async set(data: Record<string, unknown>) {
              const store =
                name === "users" ? mockUsersStore : mockNotificationsStore;
              store.set(docId, { ...data });
            },
            async update(data: Record<string, unknown>) {
              const store =
                name === "users" ? mockUsersStore : mockNotificationsStore;
              store.set(docId, { ...(store.get(docId) ?? {}), ...data });
            },
          };
        },
        where: (field: string, _op: string, val: unknown) => ({
          where: (field2: string, _op2: string, val2: unknown) => ({
            limit: () => ({
              async get() {
                const hits = Array.from(mockNotificationsStore.values()).filter(
                  (n) => n[field] === val && n[field2] === val2
                );
                return {
                  empty: hits.length === 0,
                  docs: hits.map((d) => ({ id: String(d.id), data: () => d })),
                };
              },
            }),
          }),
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

import { requireAuth } from "@/lib/server/auth";
import { defaultGeminiGateway } from "@/lib/server/ai/gemini-client";
import { runNotificationAgent } from "@/lib/server/ai/notification-agent";

describe("All 6 Google Service Integrations", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    mockUsersStore.clear();
    mockNotificationsStore.clear();
    mockSendMulticast.mockReset();
    mockVerifyIdToken.mockReset();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  // 1. Google Gemini API
  it("1. Google Gemini API: requires GEMINI_API_KEY and refuses to fake responses when unconfigured", async () => {
    delete process.env.GEMINI_API_KEY;
    expect(defaultGeminiGateway.isConfigured()).toBe(false);

    await expect(
      defaultGeminiGateway.generateStructuredJson({
        systemInstruction: "test",
        parts: [{ text: "hello" }],
        responseSchema: {} as never,
      })
    ).rejects.toThrow(/GEMINI_API_KEY is not configured/);
  });

  // 2. Firebase Authentication & RBAC
  it("2. Firebase Auth: verifies Bearer tokens and enforces role-based authorization", async () => {
    const unauthReq = new NextRequest("http://localhost/api/reports");
    await expect(requireAuth(unauthReq)).rejects.toThrow(
      /Missing authentication token/
    );

    mockVerifyIdToken.mockResolvedValueOnce({
      uid: "u-student",
      email: "student@campus.edu",
      name: "Student",
    });
    mockUsersStore.set("u-student", {
      uid: "u-student",
      email: "student@campus.edu",
      displayName: "Student",
      role: "user",
    });

    const studentReq = new NextRequest("http://localhost/api/admin/seed-demo", {
      headers: { Authorization: "Bearer valid-student-token" },
    });

    await expect(requireAuth(studentReq, ["admin"])).rejects.toThrow(
      /do not have permission/
    );

    mockVerifyIdToken.mockResolvedValueOnce({
      uid: "u-staff",
      email: "staff@campus.edu",
      role: "staff",
    });
    mockUsersStore.set("u-staff", {
      uid: "u-staff",
      email: "staff@campus.edu",
      displayName: "Desk Staff",
      role: "staff",
    });

    const staffReq = new NextRequest("http://localhost/api/matches/123", {
      headers: { Authorization: "Bearer valid-staff-token" },
    });
    const authedStaff = await requireAuth(staffReq, ["staff", "admin"]);
    expect(authedStaff.role).toBe("staff");
  });

  // 3. Firebase Firestore Privacy Sanitization
  it("3. Firebase Firestore: restricts private user info and hidden verification traits from non-owners", () => {
    const userDoc = {
      uid: "u-1",
      email: "private@campus.edu",
      displayName: "Alex",
      phoneNumber: "+1-555-0100",
      campusId: "STU-999",
      role: "user",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const publicView = sanitizeUserProfile(userDoc, "other-user", "user");
    expect(publicView).not.toHaveProperty("email");
    expect(publicView).not.toHaveProperty("phoneNumber");
    expect(publicView).not.toHaveProperty("campusId");

    const ownerView = sanitizeUserProfile(userDoc, "u-1", "user");
    expect(ownerView.email).toBe("private@campus.edu");

    const foundDoc = {
      id: "found-1",
      reporterId: "u-finder",
      reporterName: "Maya",
      reporterEmail: "maya@campus.edu",
      status: "open",
      title: "Blue Bottle",
      category: "accessories",
      description: "Found in library",
      color: "Blue",
      attributes: { colors: ["Blue"] },
      imageUrls: ["/api/uploads/file?path=uploads/found/u-finder/img.jpg"],
      location: { lat: 37.87, lng: -122.25, label: "Library", radiusMeters: 100 },
      eventTimestamp: Timestamp.now(),
      hiddenVerificationTrait: "Initials A.R. scratched on bottom",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const claimantView = sanitizeReportForViewer(
      foundDoc,
      "found",
      "u-claimant",
      "user"
    );
    expect(claimantView).not.toHaveProperty("hiddenVerificationTrait");
    expect(claimantView.reporterEmail).toBeUndefined();
    expect(claimantView.imageUrls).toEqual([]);
  });

  // 4. Firebase Cloud Storage Image Validation
  it("4. Firebase Cloud Storage: validates MIME types, magic bytes, and 5 MB limit", () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    expect(validateImageSignature(validPng, "image/png").valid).toBe(true);

    // Spoofed PNG bytes declared as JPEG must fail
    expect(validateImageSignature(validPng, "image/jpeg").valid).toBe(false);

    // Unsupported MIME type must fail
    expect(validateImageSignature(validPng, "image/svg+xml").valid).toBe(false);

    // Oversized image (> 5 MB) must fail
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 10);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(validateImageSignature(oversized, "image/jpeg").valid).toBe(false);
  });

  // 5. Firebase Cloud Messaging (FCM)
  it("5. Firebase Cloud Messaging: sends multicast push alerts, prunes invalid tokens, and deduplicates", async () => {
    mockUsersStore.set("u-owner", {
      uid: "u-owner",
      notificationPrefs: { pushEnabled: true },
      fcmTokens: [
        { token: "valid-token-1" },
        { token: "stale-token-2" },
      ],
    });

    mockSendMulticast.mockResolvedValueOnce({
      successCount: 1,
      responses: [
        { success: true },
        {
          success: false,
          error: { code: "messaging/registration-token-not-registered" },
        },
      ],
    });

    const first = await runNotificationAgent({
      userId: "u-owner",
      eventType: "match_found",
      matchId: "m-1",
      safeItemLabel: "electronics",
      approximateZone: "Engineering Hall",
      linkUrl: "/matches?match=m-1",
    });

    expect(first.dispatched).toBe(true);
    expect(first.pushSentCount).toBe(1);
    expect(first.prunedInvalidTokens).toBe(1);
    expect(mockUsersStore.get("u-owner")?.fcmTokens).toEqual([
      { token: "valid-token-1" },
    ]);

    // Second identical call must be deduplicated
    const second = await runNotificationAgent({
      userId: "u-owner",
      eventType: "match_found",
      matchId: "m-1",
      safeItemLabel: "electronics",
      approximateZone: "Engineering Hall",
      linkUrl: "/matches?match=m-1",
    });
    expect(second.deduplicated).toBe(true);
    expect(second.dispatched).toBe(false);
  });

  // 6. Google Maps Platform
  it("6. Google Maps Platform: geocodes, calculates proximity, obfuscates approximate locations, and falls back cleanly", async () => {
    delete process.env.GOOGLE_MAPS_SERVER_API_KEY;
    delete process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

    await expect(
      geocodeAddressWithGoogleMaps("Main Library Berkeley")
    ).rejects.toThrow(/GOOGLE_MAPS_SERVER_API_KEY is not configured/);

    // Proximity without server key uses accurate Haversine fallback
    const lib = { lat: 37.8719, lng: -122.2585 };
    const eng = { lat: 37.8742, lng: -122.2571 };
    const fallbackProx = await calculateProximityWithGoogleMaps(lib, eng);
    expect(fallbackProx.source).toBe("haversine_fallback");
    expect(fallbackProx.straightLineMeters).toBe(
      haversineDistanceMeters(lib, eng)
    );

    // With server key configured, calls Google Geocoding & Distance Matrix APIs
    process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-maps-key";

    const mockGeocodeFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          status: "OK",
          results: [
            {
              formatted_address: "Main Science Library, Campus Way",
              place_id: "ChIJ123",
              geometry: { location: { lat: 37.8719, lng: -122.2585 } },
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const place = await geocodeAddressWithGoogleMaps(
      "Main Science Library",
      mockGeocodeFetch
    );
    expect(place.placeId).toBe("ChIJ123");
    expect(place.lat).toBe(37.8719);

    const mockMatrixFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          status: "OK",
          rows: [
            {
              elements: [
                {
                  status: "OK",
                  distance: { value: 340 },
                  duration: { value: 255 },
                },
              ],
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const matrixProx = await calculateProximityWithGoogleMaps(
      lib,
      eng,
      mockMatrixFetch
    );
    expect(matrixProx.source).toBe("google_distance_matrix");
    expect(matrixProx.walkingDistanceMeters).toBe(340);
    expect(matrixProx.walkingDurationSeconds).toBe(255);

    // Approximate location obfuscation enforces minimum 100m privacy radius
    const approx = obfuscateApproximateLocation({
      lat: 37.871943,
      lng: -122.258512,
      radiusMeters: 50,
    });
    expect(approx.radiusMeters).toBe(100);
  });
});
