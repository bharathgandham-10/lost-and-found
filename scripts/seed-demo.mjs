/**
 * Standalone demonstration seed script for The Lost & Found Detective.
 * Usage:
 *   ALLOW_DEMO_SEED=true node scripts/seed-demo.mjs
 *
 * All documents written by this script are strictly isolated with `isDemo: true`
 * and `demo-*` IDs so production queries remain untouched.
 */
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import crypto from "node:crypto";

if (process.env.ALLOW_DEMO_SEED !== "true") {
  console.error(
    "Refusing to run demo seed: set ALLOW_DEMO_SEED=true in your environment."
  );
  process.exit(1);
}

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(
  /\\n/g,
  "\n"
);
const hmacSecret =
  process.env.APP_HMAC_SECRET ?? "dev-only-ephemeral-hmac-secret";

if (!projectId || !clientEmail || !privateKey) {
  console.error(
    "Missing FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY."
  );
  process.exit(1);
}

if (getApps().length === 0) {
  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });
}

const db = getFirestore();
const now = Timestamp.now();
const hoursAgo = (h) => Timestamp.fromMillis(Date.now() - h * 3600_000);
const hashCode = (code) =>
  crypto
    .createHmac("sha256", hmacSecret)
    .update(code.trim().toUpperCase())
    .digest("hex");

async function main() {
  const batch = db.batch();

  batch.set(
    db.collection("users").doc("demo-user-alex"),
    {
      uid: "demo-user-alex",
      email: "demo.alex@campus.edu",
      displayName: "Alex Rivera (Demo)",
      role: "user",
      campusId: "STU-90124",
      fcmTokens: [],
      notificationPrefs: { pushEnabled: true, emailFallback: true },
      isDemo: true,
      createdAt: hoursAgo(48),
      updatedAt: now,
    },
    { merge: true }
  );

  batch.set(
    db.collection("users").doc("demo-user-maya"),
    {
      uid: "demo-user-maya",
      email: "demo.maya@campus.edu",
      displayName: "Maya Lin (Demo)",
      role: "user",
      campusId: "STU-88412",
      fcmTokens: [],
      notificationPrefs: { pushEnabled: true, emailFallback: true },
      isDemo: true,
      createdAt: hoursAgo(48),
      updatedAt: now,
    },
    { merge: true }
  );

  batch.set(db.collection("lostReports").doc("demo-lost-101"), {
    id: "demo-lost-101",
    reporterId: "demo-user-alex",
    reporterName: "Alex Rivera (Demo)",
    reporterEmail: "demo.alex@campus.edu",
    status: "matched",
    title: "Navy Hydro Flask 32oz Bottle",
    category: "accessories",
    description:
      "Matte navy blue insulated bottle with a black straw lid left on the 2nd floor study table.",
    color: "Navy Blue, Black",
    brand: "Hydro Flask",
    attributes: {
      colors: ["Navy Blue", "Black"],
      brand: "Hydro Flask",
      distinguishingFeatures: ["Straw cap", "Outdoor sticker"],
      extractedKeywords: ["navy", "hydro", "flask", "bottle", "library"],
    },
    imageUrls: ["/items/navy-bottle.svg"],
    location: {
      lat: 37.8719,
      lng: -122.2585,
      label: "Main Science Library — 2nd Floor Study Commons",
      building: "Main Science Library",
      radiusMeters: 150,
    },
    eventTimestamp: hoursAgo(18),
    additionalIdentifyingInfo:
      "Redwood National Park sticker and scratched initials A.R.",
    dedupeKey: "demo-dedupe-lost-101",
    isDemo: true,
    createdAt: hoursAgo(17),
    updatedAt: hoursAgo(4),
  });

  batch.set(db.collection("foundReports").doc("demo-found-201"), {
    id: "demo-found-201",
    reporterId: "demo-user-maya",
    reporterName: "Maya Lin (Demo)",
    reporterEmail: "demo.maya@campus.edu",
    status: "matched",
    title: "Dark Blue Insulated Metal Water Bottle",
    category: "accessories",
    description:
      "Found a dark blue stainless bottle near the 2nd floor library windows.",
    color: "Dark Blue, Black",
    brand: "Hydro Flask",
    attributes: {
      colors: ["Dark Blue", "Black"],
      brand: "Hydro Flask",
      distinguishingFeatures: ["Hidden verification traits stored securely"],
      extractedKeywords: ["bottle", "blue", "hydro", "flask", "library"],
    },
    imageUrls: ["/items/navy-bottle-found.svg"],
    location: {
      lat: 37.872,
      lng: -122.2583,
      label: "Main Science Library — 2nd Floor Study Commons",
      building: "Main Science Library",
      radiusMeters: 80,
    },
    eventTimestamp: hoursAgo(15),
    custodyType: "venue_desk",
    venueName: "Main Science Library Security & Circulation Desk",
    hiddenVerificationTrait:
      "Redwood National Park sticker and scratched initials A.R. on bottom rim.",
    dedupeKey: "demo-dedupe-found-201",
    isDemo: true,
    createdAt: hoursAgo(15),
    updatedAt: hoursAgo(4),
  });

  const matchId = "demo-lost-101_demo-found-201";
  batch.set(db.collection("matches").doc(matchId), {
    id: matchId,
    lostReportId: "demo-lost-101",
    foundReportId: "demo-found-201",
    lostUserId: "demo-user-alex",
    foundUserId: "demo-user-maya",
    score: 94,
    scoreBreakdown: { visual: 96, semantic: 93, spatial: 98, temporal: 90 },
    rationale: [
      "Visual attributes matched Hydro Flask bottle & dark blue colorway.",
      "Spatial proximity: 19m inside Main Science Library 2nd Floor.",
    ],
    status: "verified",
    isDemo: true,
    createdAt: hoursAgo(4),
    updatedAt: hoursAgo(2),
  });

  batch.set(db.collection("verificationChallenges").doc(matchId), {
    id: matchId,
    matchId,
    lostReportId: "demo-lost-101",
    foundReportId: "demo-found-201",
    lostUserId: "demo-user-alex",
    foundUserId: "demo-user-maya",
    questions: [
      {
        id: "q-1",
        prompt: "Describe the park sticker near the base of the bottle.",
      },
    ],
    expectedKeywords: ["redwood", "a.r", "ar"],
    submittedAnswers: { "q-1": "Redwood National Park sticker" },
    attemptCount: 1,
    maxAttempts: 2,
    decision: "verified",
    confidence: 97,
    reasoning: "Private sticker trait matched.",
    isDemo: true,
    createdAt: hoursAgo(4),
    updatedAt: hoursAgo(2),
  });

  batch.set(db.collection("recoveryRecords").doc(matchId), {
    id: matchId,
    matchId,
    lostReportId: "demo-lost-101",
    foundReportId: "demo-found-201",
    lostUserId: "demo-user-alex",
    foundUserId: "demo-user-maya",
    handoffMode: "venue_desk",
    meetingLocation: "Main Science Library Security & Circulation Desk",
    scheduledWindowLabel: "Today, 3:00 PM – 5:30 PM",
    handoffCodeHash: hashCode("LFD-849A"),
    handoffCodeMasked: "LFD-***A",
    status: "scheduled",
    isDemo: true,
    createdAt: hoursAgo(2),
    updatedAt: hoursAgo(1),
  });

  batch.set(db.collection("notifications").doc("demo-notif-1"), {
    id: "demo-notif-1",
    userId: "demo-user-alex",
    type: "recovery_scheduled",
    title: "Demo Pickup Scheduled",
    body: "Your demo bottle match is verified and scheduled for pickup.",
    linkUrl: `/verify?match=${matchId}`,
    matchId,
    read: false,
    isDemo: true,
    createdAt: hoursAgo(1),
    updatedAt: hoursAgo(1),
  });

  await batch.commit();
  console.log("Demo seed completed cleanly (all records marked isDemo=true).");
}

main().catch((err) => {
  console.error("Demo seed failed:", err);
  process.exit(1);
});
