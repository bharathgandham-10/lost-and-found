import { haversineMeters } from "@/lib/utils";
import type {
  CreateFoundReportInput,
  CreateLostReportInput,
  ItemReport,
  MatchCandidate,
  ScoreBreakdown,
} from "@/types";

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

export function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    )
  ).slice(0, 12);
}

/**
 * Deterministic client-side simulation of Agents 1-3 (Image Intelligence,
 * Description Extraction, and Lost & Found Matching) until wired to the
 * Next.js + Gemini + Firestore backend in Phase 3.
 */
export function computeSimulatedMatch(
  lostItem: ItemReport,
  foundItem: ItemReport
): { score: number; breakdown: ScoreBreakdown; rationale: string[] } | null {
  if (lostItem.status === "recovered" || foundItem.status === "recovered") {
    return null;
  }

  // Category alignment
  const sameCategory = lostItem.category === foundItem.category;
  if (!sameCategory) return null;

  // Color & Brand visual overlap
  const lostColors = lostItem.attributes.colors.map((c) => c.toLowerCase());
  const foundColors = foundItem.attributes.colors.map((c) => c.toLowerCase());
  const colorMatch = lostColors.some((lc) =>
    foundColors.some((fc) => fc.includes(lc) || lc.includes(fc))
  );
  const brandMatch =
    Boolean(lostItem.attributes.brand && foundItem.attributes.brand) &&
    lostItem.attributes.brand?.toLowerCase() ===
      foundItem.attributes.brand?.toLowerCase();

  const visual = Math.min(
    99,
    55 + (colorMatch ? 22 : 0) + (brandMatch ? 20 : 8)
  );

  // Semantic keyword overlap
  const lostKw = new Set([
    ...(lostItem.attributes.extractedKeywords ?? []),
    ...extractKeywords(`${lostItem.title} ${lostItem.description}`),
  ]);
  const foundKw = new Set([
    ...(foundItem.attributes.extractedKeywords ?? []),
    ...extractKeywords(`${foundItem.title} ${foundItem.description}`),
  ]);
  let overlap = 0;
  lostKw.forEach((k) => {
    if (foundKw.has(k)) overlap++;
  });
  const semantic = Math.min(98, 48 + overlap * 12);

  // Spatial proximity (Google Maps coords)
  const distMeters = haversineMeters(
    lostItem.location.lat,
    lostItem.location.lng,
    foundItem.location.lat,
    foundItem.location.lng
  );
  const spatial =
    distMeters <= 120
      ? 96
      : distMeters <= 350
        ? 85
        : distMeters <= 900
          ? 70
          : 48;

  // Temporal plausibility: found should generally be after lost (with 2h grace)
  const lostMs = new Date(lostItem.eventTimestamp).getTime();
  const foundMs = new Date(foundItem.eventTimestamp).getTime();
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
      `Visual intelligence matched ${brandMatch ? foundItem.attributes.brand : "item"} profile & ${colorMatch ? "colorway" : "form factor"}.`
    );
  }
  rationale.push(
    `Spatial correlation: ${Math.round(distMeters)}m between ${lostItem.location.building ?? "reported"} and ${foundItem.location.building ?? "found"} pins.`
  );
  rationale.push(
    diffHours >= 0
      ? `Temporal causality verified (found ${Math.max(1, Math.round(diffHours))}h after last seen).`
      : "Reported within 2-hour clock tolerance window."
  );

  return {
    score,
    breakdown: { visual, semantic, spatial, temporal },
    rationale,
  };
}

export function buildVerificationQuestions(foundItem: ItemReport) {
  const hidden = foundItem.additionalIdentifyingInfo?.trim();
  const keywords = hidden ? extractKeywords(hidden) : [];
  return [
    {
      id: "q-1",
      prompt: hidden
        ? "Name one specific hidden mark, sticker, serial detail, or inner item that proves this is yours."
        : `Describe a unique scratch, accessory, or identifying mark on the ${foundItem.title}.`,
      hint: "Answer with specific words (e.g., sticker name, initials, inner note).",
      expectedKeywords:
        keywords.length > 0
          ? keywords
          : extractKeywords(
              `${foundItem.attributes.brand ?? ""} ${foundItem.attributes.colors.join(" ")}`
            ),
    },
    {
      id: "q-2",
      prompt: `Confirm the exact building or area where it was ${foundItem.location.building ? "likely left" : "lost"} and approximate color.`,
      hint: "Include building name and primary color.",
      expectedKeywords: extractKeywords(
        `${foundItem.location.label} ${foundItem.attributes.colors.join(" ")}`
      ),
    },
  ];
}

export function gradeVerificationAnswers(
  match: MatchCandidate,
  answers: Record<string, string>
): {
  decision: "verified" | "needs_staff_review" | "rejected";
  confidence: number;
  reasoning: string;
} {
  const questions = match.verification?.questions ?? [];
  if (questions.length === 0) {
    return {
      decision: "needs_staff_review",
      confidence: 60,
      reasoning: "No automated challenge available; routed to campus staff.",
    };
  }

  let matchedQuestions = 0;
  questions.forEach((q) => {
    const response = (answers[q.id] ?? "").toLowerCase();
    const expected = q.expectedKeywords ?? [];
    const hit = expected.some((kw) => response.includes(kw));
    if (hit || response.trim().length >= 12) {
      if (hit) matchedQuestions += 1;
    }
  });

  const ratio = matchedQuestions / questions.length;
  if (ratio >= 0.5) {
    const confidence = Math.min(98, Math.round(74 + ratio * 22));
    return {
      decision: "verified",
      confidence,
      reasoning:
        "Ownership Verification Agent confirmed matching private traits with high semantic confidence.",
    };
  }

  const nextAttempts = (match.verification?.attemptCount ?? 0) + 1;
  if (nextAttempts >= (match.verification?.maxAttempts ?? 2)) {
    return {
      decision: "needs_staff_review",
      confidence: 42,
      reasoning:
        "Answers did not match private traits after max attempts; escalated to campus desk staff.",
    };
  }

  return {
    decision: "rejected",
    confidence: 28,
    reasoning:
      "Submitted details did not align with the finder's hidden identifying traits. Try again with more specific details.",
  };
}

export function createLostItemRecord(
  input: CreateLostReportInput,
  reporter: { uid: string; name: string; email: string }
): ItemReport {
  const now = new Date().toISOString();
  return {
    id: `lost-${Date.now().toString(36)}`,
    type: "lost",
    reporterId: reporter.uid,
    reporterName: reporter.name,
    reporterEmail: reporter.email,
    status: "open",
    title: input.title.trim(),
    category: input.category,
    description: input.description.trim(),
    attributes: {
      colors: input.color
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
      brand: input.brand.trim() || undefined,
      distinguishingFeatures: input.additionalIdentifyingInfo
        ? [input.additionalIdentifyingInfo.trim()]
        : [],
      aiConfidence: 93,
      extractedKeywords: extractKeywords(
        `${input.title} ${input.description} ${input.brand} ${input.color}`
      ),
    },
    imageUrls:
      input.imageUrls.length > 0 ? input.imageUrls : ["/items/navy-bottle.svg"],
    location: input.location,
    eventTimestamp: input.eventTimestamp,
    additionalIdentifyingInfo: input.additionalIdentifyingInfo.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

export function createFoundItemRecord(
  input: CreateFoundReportInput,
  reporter: { uid: string; name: string; email: string }
): ItemReport {
  const now = new Date().toISOString();
  return {
    id: `found-${Date.now().toString(36)}`,
    type: "found",
    reporterId: reporter.uid,
    reporterName: reporter.name,
    reporterEmail: reporter.email,
    status: "open",
    title: input.title.trim(),
    category: input.category,
    description: input.description.trim(),
    attributes: {
      colors: input.color
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
      brand: input.brand.trim() || undefined,
      distinguishingFeatures: ["AI visual features indexed privately"],
      aiConfidence: 94,
      extractedKeywords: extractKeywords(
        `${input.title} ${input.description} ${input.brand} ${input.color}`
      ),
    },
    imageUrls:
      input.imageUrls.length > 0
        ? input.imageUrls
        : ["/items/navy-bottle-found.svg"],
    location: input.location,
    eventTimestamp: input.eventTimestamp,
    custodyType: input.custodyType,
    venueName: input.venueName,
    additionalIdentifyingInfo: input.hiddenVerificationTrait.trim(),
    createdAt: now,
    updatedAt: now,
  };
}
