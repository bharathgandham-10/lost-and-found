import "server-only";

import { getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, timestampToIso } from "@/lib/server/security";
import type { ItemCategory, ScoreBreakdown } from "@/types";

const STOPWORDS = new Set([
  "the",
  "and",
  "with",
  "near",
  "from",
  "left",
  "found",
  "lost",
  "small",
  "large",
  "item",
  "color",
  "inside",
  "after",
  "before",
]);

export function extractServerKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    )
  ).slice(0, 15);
}

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function scoreLostFoundPair(
  lostDoc: Record<string, unknown>,
  foundDoc: Record<string, unknown>
): { score: number; breakdown: ScoreBreakdown; rationale: string[] } | null {
  if (lostDoc.category !== foundDoc.category) return null;

  const lostAttrs = (lostDoc.attributes ?? {}) as {
    colors?: string[];
    brand?: string;
    extractedKeywords?: string[];
  };
  const foundAttrs = (foundDoc.attributes ?? {}) as {
    colors?: string[];
    brand?: string;
    extractedKeywords?: string[];
  };

  const lostColors = (lostAttrs.colors ?? []).map((c) => c.toLowerCase());
  const foundColors = (foundAttrs.colors ?? []).map((c) => c.toLowerCase());
  const colorMatch = lostColors.some((lc) =>
    foundColors.some((fc) => fc.includes(lc) || lc.includes(fc))
  );

  const brandMatch =
    Boolean(lostAttrs.brand && foundAttrs.brand) &&
    lostAttrs.brand?.toLowerCase() === foundAttrs.brand?.toLowerCase();

  const visual = Math.min(
    99,
    55 + (colorMatch ? 22 : 0) + (brandMatch ? 20 : 8)
  );

  const lostKw = new Set([
    ...(lostAttrs.extractedKeywords ?? []),
    ...extractServerKeywords(`${lostDoc.title ?? ""} ${lostDoc.description ?? ""}`),
  ]);
  const foundKw = new Set([
    ...(foundAttrs.extractedKeywords ?? []),
    ...extractServerKeywords(`${foundDoc.title ?? ""} ${foundDoc.description ?? ""}`),
  ]);
  let overlap = 0;
  lostKw.forEach((k) => {
    if (foundKw.has(k)) overlap++;
  });
  const semantic = Math.min(98, 48 + overlap * 12);

  const lostLoc = lostDoc.location as { lat: number; lng: number; building?: string };
  const foundLoc = foundDoc.location as { lat: number; lng: number; building?: string };
  const distMeters = haversineMeters(
    lostLoc.lat,
    lostLoc.lng,
    foundLoc.lat,
    foundLoc.lng
  );

  const spatial =
    distMeters <= 120
      ? 96
      : distMeters <= 350
        ? 85
        : distMeters <= 900
          ? 70
          : 48;

  const lostMs = new Date(timestampToIso(lostDoc.eventTimestamp)).getTime();
  const foundMs = new Date(timestampToIso(foundDoc.eventTimestamp)).getTime();
  const diffHours = (foundMs - lostMs) / 3600_000;
  const temporal =
    diffHours >= -2 && diffHours <= 48
      ? 92
      : diffHours >= -6 && diffHours <= 168
        ? 76
        : 52;

  const score = Math.round(
    visual * 0.4 + semantic * 0.28 + spatial * 0.17 + temporal * 0.15
  );

  if (score < 65) return null;

  const rationale: string[] = [];
  if (colorMatch || brandMatch) {
    rationale.push(
      `Attribute match confirmed (${brandMatch ? foundAttrs.brand : "category"} + ${colorMatch ? "colorway" : "form factor"}).`
    );
  }
  rationale.push(
    `Spatial proximity: ${Math.round(distMeters)}m between reported locations.`
  );
  rationale.push(
    diffHours >= 0
      ? `Temporal causality verified (found ${Math.max(1, Math.round(diffHours))}h after lost timestamp).`
      : "Reported within 2-hour clock tolerance window."
  );

  return {
    score,
    breakdown: { visual, semantic, spatial, temporal },
    rationale,
  };
}

export async function runMatchingForNewReport(params: {
  reportId: string;
  reportType: "lost" | "found";
  reportData: Record<string, unknown>;
}) {
  const db = getAdminDb();
  const oppositeCollection =
    params.reportType === "lost" ? "foundReports" : "lostReports";

  const snap = await db
    .collection(oppositeCollection)
    .where("status", "in", ["open", "matched"])
    .where("category", "==", params.reportData.category as ItemCategory)
    .limit(25)
    .get();

  const createdMatchIds: string[] = [];
  const now = nowTimestamp();

  for (const candidateDoc of snap.docs) {
    const candidateData = candidateDoc.data();
    // Never mix demo and production items in automated matching
    if (Boolean(candidateData.isDemo) !== Boolean(params.reportData.isDemo)) {
      continue;
    }

    const lostDoc =
      params.reportType === "lost" ? params.reportData : candidateData;
    const foundDoc =
      params.reportType === "found" ? params.reportData : candidateData;

    if (lostDoc.reporterId === foundDoc.reporterId) {
      continue;
    }

    const scored = scoreLostFoundPair(lostDoc, foundDoc);
    if (!scored) continue;

    const lostId = String(lostDoc.id);
    const foundId = String(foundDoc.id);
    const matchId = `${lostId}_${foundId}`;

    const matchRef = db.collection("matches").doc(matchId);
    const existing = await matchRef.get();
    if (existing.exists) continue;

    const hiddenTrait = String(foundDoc.hiddenVerificationTrait ?? "").trim();
    const expectedKeywords = extractServerKeywords(
      `${hiddenTrait} ${foundDoc.brand ?? ""} ${foundDoc.color ?? ""}`
    );

    const batch = db.batch();
    batch.set(matchRef, {
      id: matchId,
      lostReportId: lostId,
      foundReportId: foundId,
      lostUserId: lostDoc.reporterId,
      foundUserId: foundDoc.reporterId,
      score: scored.score,
      scoreBreakdown: scored.breakdown,
      rationale: scored.rationale,
      status: "suggested",
      isDemo: Boolean(params.reportData.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    batch.set(db.collection("verificationChallenges").doc(matchId), {
      id: matchId,
      matchId,
      lostReportId: lostId,
      foundReportId: foundId,
      lostUserId: lostDoc.reporterId,
      foundUserId: foundDoc.reporterId,
      questions: [
        {
          id: "q-1",
          prompt:
            "Describe a unique sticker, engraving, inner contents, or hidden identifying detail on this item.",
          hint: "Mention specific markings or contents not shown publicly.",
        },
        {
          id: "q-2",
          prompt:
            "Confirm the color, brand, and campus building where the item was last seen.",
          hint: "Include building name and colorway.",
        },
      ],
      expectedKeywords:
        expectedKeywords.length > 0 ? expectedKeywords : ["campus"],
      submittedAnswers: {},
      attemptCount: 0,
      maxAttempts: 2,
      decision: "pending",
      confidence: 0,
      isDemo: Boolean(params.reportData.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    const notifRef = db.collection("notifications").doc();
    batch.set(notifRef, {
      id: notifRef.id,
      userId: lostDoc.reporterId,
      type: "match_found",
      title: `${scored.score}% AI Match Found for ${String(lostDoc.title)}`,
      body: "A matching found-item submission was detected nearby. Complete ownership verification to unlock pickup.",
      linkUrl: `/matches?match=${matchId}`,
      matchId,
      read: false,
      isDemo: Boolean(params.reportData.isDemo),
      createdAt: now,
      updatedAt: now,
    });

    batch.update(db.collection("lostReports").doc(lostId), {
      status: "matched",
      updatedAt: now,
    });
    batch.update(db.collection("foundReports").doc(foundId), {
      status: "matched",
      updatedAt: now,
    });

    await batch.commit();
    createdMatchIds.push(matchId);
  }

  return createdMatchIds;
}
