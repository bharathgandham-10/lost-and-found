import "server-only";

import { Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { hashHandoffCode } from "@/lib/server/security";

/**
 * Demonstration seed records strictly tagged with `isDemo: true` and `demo-*` IDs
 * so they remain completely isolated from production reports (`includeDemo=false` default).
 */
export async function seedDemoCollections() {
  const db = getAdminDb();
  const now = Timestamp.now();
  const hoursAgo = (h: number) =>
    Timestamp.fromMillis(Date.now() - h * 3600_000);

  const batch = db.batch();

  // Demo Users
  const demoUsers = [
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
    {
      uid: "demo-staff-elena",
      email: "demo.staff@campus.edu",
      displayName: "Elena Vance (Demo Staff)",
      role: "staff",
      campusId: "STAFF-104",
      fcmTokens: [],
      notificationPrefs: { pushEnabled: true, emailFallback: true },
      isDemo: true,
      createdAt: hoursAgo(72),
      updatedAt: now,
    },
  ];

  for (const u of demoUsers) {
    batch.set(db.collection("users").doc(u.uid), u, { merge: true });
  }

  // Demo Lost Report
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
    additionalIdentifyingInfo: "Redwood National Park sticker and scratched initials A.R.",
    dedupeKey: "demo-dedupe-lost-101",
    isDemo: true,
    createdAt: hoursAgo(17),
    updatedAt: hoursAgo(4),
  });

  // Demo Found Report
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
      distinguishingFeatures: ["AI visual features indexed privately"],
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

  // Demo Match
  const demoMatchId = "demo-lost-101_demo-found-201";
  batch.set(db.collection("matches").doc(demoMatchId), {
    id: demoMatchId,
    lostReportId: "demo-lost-101",
    foundReportId: "demo-found-201",
    lostUserId: "demo-user-alex",
    foundUserId: "demo-user-maya",
    score: 94,
    scoreBreakdown: { visual: 96, semantic: 93, spatial: 98, temporal: 90 },
    rationale: [
      "Visual attributes matched Hydro Flask bottle & matte dark blue colorway.",
      "Spatial proximity: 19m inside Main Science Library 2nd Floor.",
      "Found 3 hours after last-seen timestamp.",
    ],
    status: "verified",
    isDemo: true,
    createdAt: hoursAgo(4),
    updatedAt: hoursAgo(2),
  });

  // Demo Verification Challenge
  batch.set(db.collection("verificationChallenges").doc(demoMatchId), {
    id: demoMatchId,
    matchId: demoMatchId,
    lostReportId: "demo-lost-101",
    foundReportId: "demo-found-201",
    lostUserId: "demo-user-alex",
    foundUserId: "demo-user-maya",
    questions: [
      {
        id: "q-1",
        prompt: "Describe the park sticker near the base of the bottle.",
        hint: "Mention the park or tree graphic.",
      },
      {
        id: "q-2",
        prompt: "What initials are scratched onto the bottom rim?",
      },
    ],
    expectedKeywords: ["redwood", "a.r", "ar"],
    submittedAnswers: {
      "q-1": "Redwood National Park sticker",
      "q-2": "A.R.",
    },
    attemptCount: 1,
    maxAttempts: 2,
    decision: "verified",
    confidence: 97,
    reasoning: "Private sticker and initials matched the secured found report.",
    isDemo: true,
    createdAt: hoursAgo(4),
    updatedAt: hoursAgo(2),
  });

  // Demo Recovery Record
  batch.set(db.collection("recoveryRecords").doc(demoMatchId), {
    id: demoMatchId,
    matchId: demoMatchId,
    lostReportId: "demo-lost-101",
    foundReportId: "demo-found-201",
    lostUserId: "demo-user-alex",
    foundUserId: "demo-user-maya",
    handoffMode: "venue_desk",
    meetingLocation: "Main Science Library Security & Circulation Desk",
    scheduledWindowLabel: "Today, 3:00 PM – 5:30 PM",
    handoffCodeHash: hashHandoffCode("LFD-849A"),
    handoffCodeMasked: "LFD-***A",
    status: "scheduled",
    isDemo: true,
    createdAt: hoursAgo(2),
    updatedAt: hoursAgo(1),
  });

  // Demo Notification
  batch.set(db.collection("notifications").doc("demo-notif-1"), {
    id: "demo-notif-1",
    userId: "demo-user-alex",
    type: "recovery_scheduled",
    title: "Demo Pickup Scheduled",
    body: "Your demo bottle match is verified and scheduled for pickup.",
    linkUrl: `/verify?match=${demoMatchId}`,
    matchId: demoMatchId,
    read: false,
    isDemo: true,
    createdAt: hoursAgo(1),
    updatedAt: hoursAgo(1),
  });

  await batch.commit();

  return {
    seeded: {
      users: demoUsers.length,
      lostReports: 1,
      foundReports: 1,
      matches: 1,
      verificationChallenges: 1,
      recoveryRecords: 1,
      notifications: 1,
    },
  };
}
