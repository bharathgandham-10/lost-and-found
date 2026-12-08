import "server-only";

import type { Schema } from "@google/genai";
import {
  defaultGeminiGateway,
  type GeminiGateway,
  type GeminiPartInput,
  Type,
} from "@/lib/server/ai/gemini-client";
import type { ImagePayload } from "@/lib/server/ai/image-intelligence";
import {
  type DescriptionExtractionOutput,
  type GeminiPairwiseMatchOutput,
  geminiPairwiseMatchOutputSchema,
  type ImageIntelligenceOutput,
  type RecommendedNextAction,
  type WeightedMatchResult,
} from "@/lib/server/ai/types";
import type { GeoLocation, ItemCategory } from "@/types";

export interface ComparableReport {
  id: string;
  type: "lost" | "found";
  title: string;
  category: ItemCategory;
  description: string;
  colors: string[];
  brand: string | null;
  model: string | null;
  distinctiveCharacteristics: string[];
  location: GeoLocation;
  eventTimestamp: string;
  imageIntelligence?: ImageIntelligenceOutput | null;
  descriptionExtraction?: DescriptionExtractionOutput | null;
  images?: ImagePayload[];
}

export const HEURISTIC_CONFIDENCE_DISCLAIMER =
  "AI heuristic similarity score (0–100) for triage only — not a verified probability of ownership.";

const PAIRWISE_MATCH_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    imageSimilarityScore: { type: Type.NUMBER },
    distinctiveMatchScore: { type: Type.NUMBER },
    brandModelMatchScore: { type: Type.NUMBER },
    colorCategoryMatchScore: { type: Type.NUMBER },
    matchingAttributes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    conflictingAttributes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    explanation: { type: Type.STRING },
  },
  required: [
    "imageSimilarityScore",
    "distinctiveMatchScore",
    "brandModelMatchScore",
    "colorCategoryMatchScore",
    "matchingAttributes",
    "conflictingAttributes",
    "explanation",
  ],
};

const MATCHING_SYSTEM_INSTRUCTION = `You are the Lost and Found Matching Agent.
Compare a LOST report and a FOUND report strictly on verifiable evidence.
Rules:
1. NEVER invent or assume shared traits that are absent from the inputs or images.
2. Distinctive characteristics (stickers, scratches, dents, engravings, inner contents, custom tags) are the strongest evidence.
3. A generic color + category match (e.g., both "black backpack" or "blue bottle") WITHOUT distinctive trait overlap or confirmed brand/model match must receive distinctiveMatchScore <= 30 and brandModelMatchScore <= 35.
4. If no images are attached or image evidence is inconclusive, keep imageSimilarityScore conservative (<= 40 unless visual descriptions match strongly).
5. List both matchingAttributes and conflictingAttributes clearly, and write a concise, non-probabilistic explanation.`;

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

export function computeSpatialSupportingScore(
  lostLoc: GeoLocation,
  foundLoc: GeoLocation
): { score: number; distanceMeters: number } {
  const distanceMeters = haversineMeters(
    lostLoc.lat,
    lostLoc.lng,
    foundLoc.lat,
    foundLoc.lng
  );
  const score =
    distanceMeters <= 120
      ? 95
      : distanceMeters <= 350
        ? 82
        : distanceMeters <= 900
          ? 65
          : distanceMeters <= 2500
            ? 45
            : 20;
  return { score, distanceMeters };
}

export function computeTemporalSupportingScore(
  lostIso: string,
  foundIso: string
): { score: number; diffHours: number } {
  const lostMs = new Date(lostIso).getTime();
  const foundMs = new Date(foundIso).getTime();
  const diffHours = (foundMs - lostMs) / 3600_000;

  // Found before lost (beyond 2h human memory grace) lowers plausibility
  if (diffHours < -24) return { score: 15, diffHours };
  if (diffHours < -2) return { score: 45, diffHours };
  if (diffHours <= 48) return { score: 92, diffHours };
  if (diffHours <= 168) return { score: 75, diffHours };
  return { score: 50, diffHours };
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
}

/**
 * Deterministic pairwise fallback when Gemini is unconfigured or unavailable.
 * Applies the exact same anti-generic-match rules without inventing evidence.
 */
export function deterministicPairwiseEvaluation(
  lost: ComparableReport,
  found: ComparableReport
): GeminiPairwiseMatchOutput {
  const matchingAttributes: string[] = [];
  const conflictingAttributes: string[] = [];

  // Color & Category
  const lostColors = lost.colors.map((c) => c.toLowerCase());
  const foundColors = found.colors.map((c) => c.toLowerCase());
  const colorOverlap = lostColors.filter((lc) =>
    foundColors.some((fc) => fc.includes(lc) || lc.includes(fc))
  );

  let colorCategoryMatchScore = 50; // Same category baseline
  matchingAttributes.push(`Category: ${lost.category}`);
  if (colorOverlap.length > 0) {
    colorCategoryMatchScore = 88;
    matchingAttributes.push(`Color overlap: ${colorOverlap.join(", ")}`);
  } else if (lostColors.length > 0 && foundColors.length > 0) {
    colorCategoryMatchScore = 30;
    conflictingAttributes.push(
      `Color mismatch: lost (${lost.colors.join(", ")}) vs found (${found.colors.join(", ")})`
    );
  }

  // Brand & Model
  let brandModelMatchScore = 25;
  if (lost.brand && found.brand) {
    if (lost.brand.toLowerCase() === found.brand.toLowerCase()) {
      brandModelMatchScore = 88;
      matchingAttributes.push(`Brand: ${found.brand}`);
      if (lost.model && found.model) {
        if (lost.model.toLowerCase() === found.model.toLowerCase()) {
          brandModelMatchScore = 98;
          matchingAttributes.push(`Model: ${found.model}`);
        } else {
          brandModelMatchScore = 52;
          conflictingAttributes.push(
            `Model differs: ${lost.model} vs ${found.model}`
          );
        }
      }
    } else {
      brandModelMatchScore = 10;
      conflictingAttributes.push(
        `Brand conflict: ${lost.brand} vs ${found.brand}`
      );
    }
  } else if (lost.brand || found.brand) {
    brandModelMatchScore = 35;
    conflictingAttributes.push(
      "Brand established on only one report; cannot confirm brand match."
    );
  }

  // Distinctive characteristics (highest weight)
  const lostDistinctTokens = tokenize(
    `${lost.distinctiveCharacteristics.join(" ")} ${lost.description}`
  );
  const foundDistinctTokens = tokenize(
    `${found.distinctiveCharacteristics.join(" ")} ${found.description}`
  );
  const sharedDistinctive = Array.from(lostDistinctTokens).filter(
    (t) =>
      foundDistinctTokens.has(t) &&
      !lostColors.includes(t) &&
      t !== lost.category &&
      t !== (lost.brand?.toLowerCase() ?? "")
  );

  const distinctiveMatchScore =
    sharedDistinctive.length >= 3
      ? 92
      : sharedDistinctive.length === 2
        ? 78
        : sharedDistinctive.length === 1
          ? 52
          : 15;

  if (sharedDistinctive.length > 0) {
    matchingAttributes.push(
      `Distinctive cues: ${sharedDistinctive.slice(0, 5).join(", ")}`
    );
  } else {
    conflictingAttributes.push(
      "No shared distinctive markings or unique traits identified."
    );
  }

  // Image similarity from image intelligence summaries
  const lostVis = lost.imageIntelligence?.distinctiveVisualFeatures ?? [];
  const foundVis = found.imageIntelligence?.distinctiveVisualFeatures ?? [];
  let imageSimilarityScore = 20;
  if (lostVis.length > 0 && foundVis.length > 0) {
    const visTokensLost = tokenize(lostVis.join(" "));
    const visTokensFound = tokenize(foundVis.join(" "));
    const visShared = Array.from(visTokensLost).filter((t) =>
      visTokensFound.has(t)
    );
    imageSimilarityScore = Math.min(95, 35 + visShared.length * 20);
  } else if (colorOverlap.length > 0 && brandModelMatchScore >= 80) {
    imageSimilarityScore = 58;
  }

  const explanation =
    distinctiveMatchScore >= 70
      ? `Both reports share distinctive characteristics (${sharedDistinctive
          .slice(0, 4)
          .join(", ")}) alongside compatible ${lost.category} details.`
      : "Only general category/color attributes overlap; distinctive identifying proof is still required.";

  return {
    imageSimilarityScore,
    distinctiveMatchScore,
    brandModelMatchScore,
    colorCategoryMatchScore,
    matchingAttributes,
    conflictingAttributes,
    explanation,
  };
}

/**
 * Pure weighted scoring algorithm enforcing:
 * 1. Incompatible category exclusion
 * 2. Higher weight on distinctive characteristics (38%) + visual similarity (20%)
 * 3. Spatial (8%) & temporal (8%) treated strictly as supporting evidence
 * 4. Anti-generic-match cap (<= 48) when only generic color/category match
 */
export function computeWeightedMatch(params: {
  lost: ComparableReport;
  found: ComparableReport;
  pairwise: GeminiPairwiseMatchOutput;
  analyzedByModel: string;
}): WeightedMatchResult {
  const { lost, found, pairwise, analyzedByModel } = params;

  // Rule 1: Exclude incompatible item categories
  if (lost.category !== found.category) {
    return {
      lostReportId: lost.id,
      foundReportId: found.id,
      confidenceScore: 0,
      isHeuristicScoreOnly: true,
      confidenceDisclaimer: HEURISTIC_CONFIDENCE_DISCLAIMER,
      scoreBreakdown: {
        visual: 0,
        distinctive: 0,
        brandModel: 0,
        colorCategory: 0,
        spatial: 0,
        temporal: 0,
      },
      matchingAttributes: [],
      conflictingAttributes: [
        `Incompatible item categories: lost (${lost.category}) vs found (${found.category})`,
      ],
      explanation: `Excluded automatically because item categories (${lost.category} vs. ${found.category}) are incompatible.`,
      recommendedNextAction: "dismiss_incompatible",
      analyzedByModel,
    };
  }

  const spatial = computeSpatialSupportingScore(lost.location, found.location);
  const temporal = computeTemporalSupportingScore(
    lost.eventTimestamp,
    found.eventTimestamp
  );

  // Weighted combination:
  // Distinctive (38%) + Image Similarity (20%) + Brand/Model (16%) +
  // Color/Category (10%) + Spatial (8%) + Temporal (8%)
  const rawWeighted =
    pairwise.distinctiveMatchScore * 0.38 +
    pairwise.imageSimilarityScore * 0.2 +
    pairwise.brandModelMatchScore * 0.16 +
    pairwise.colorCategoryMatchScore * 0.1 +
    spatial.score * 0.08 +
    temporal.score * 0.08;

  let confidenceScore = Math.round(Math.max(0, Math.min(100, rawWeighted)));
  const conflictingAttributes = [...pairwise.conflictingAttributes];
  const matchingAttributes = [...pairwise.matchingAttributes];

  matchingAttributes.push(
    `Location proximity: ${Math.round(spatial.distanceMeters)}m apart`
  );
  if (temporal.diffHours >= -2) {
    matchingAttributes.push(
      `Time order consistent (+${Math.max(0, Math.round(temporal.diffHours))}h)`
    );
  } else {
    conflictingAttributes.push(
      `Found timestamp is ${Math.abs(Math.round(temporal.diffHours))}h earlier than lost timestamp`
    );
  }

  // Rule 4: Prevent generic color/category match from looking like proof
  const lacksDistinctiveAndBrandEvidence =
    pairwise.distinctiveMatchScore < 40 &&
    pairwise.brandModelMatchScore < 50 &&
    pairwise.imageSimilarityScore < 55;

  let recommendedNextAction: RecommendedNextAction;
  let explanation = pairwise.explanation;

  if (lacksDistinctiveAndBrandEvidence) {
    confidenceScore = Math.min(confidenceScore, 48);
    if (
      !conflictingAttributes.some((c) =>
        c.toLowerCase().includes("generic")
      )
    ) {
      conflictingAttributes.push(
        "Generic color/category overlap without distinctive traits or verified brand/model is insufficient proof."
      );
    }
    explanation = `${pairwise.explanation} Score capped below verification threshold because generic color/category overlap alone is not proof of ownership.`;
    recommendedNextAction = "monitor_for_more_evidence";
  } else if (confidenceScore >= 72) {
    recommendedNextAction = "request_ownership_verification";
  } else if (confidenceScore >= 55) {
    recommendedNextAction = "staff_manual_review";
  } else {
    recommendedNextAction = "monitor_for_more_evidence";
  }

  return {
    lostReportId: lost.id,
    foundReportId: found.id,
    confidenceScore,
    isHeuristicScoreOnly: true,
    confidenceDisclaimer: HEURISTIC_CONFIDENCE_DISCLAIMER,
    scoreBreakdown: {
      visual: Math.round(pairwise.imageSimilarityScore),
      distinctive: Math.round(pairwise.distinctiveMatchScore),
      brandModel: Math.round(pairwise.brandModelMatchScore),
      colorCategory: Math.round(pairwise.colorCategoryMatchScore),
      spatial: spatial.score,
      temporal: temporal.score,
    },
    matchingAttributes,
    conflictingAttributes,
    explanation,
    recommendedNextAction,
    analyzedByModel,
  };
}

export async function runMatchingAgent(
  lost: ComparableReport,
  found: ComparableReport,
  gateway: GeminiGateway = defaultGeminiGateway
): Promise<WeightedMatchResult> {
  // Fast deterministic category exclusion before calling Gemini
  if (lost.category !== found.category) {
    return computeWeightedMatch({
      lost,
      found,
      pairwise: {
        imageSimilarityScore: 0,
        distinctiveMatchScore: 0,
        brandModelMatchScore: 0,
        colorCategoryMatchScore: 0,
        matchingAttributes: [],
        conflictingAttributes: [],
        explanation: "Category mismatch",
      },
      analyzedByModel: "deterministic-category-filter",
    });
  }

  if (!gateway.isConfigured()) {
    const fallbackPairwise = deterministicPairwiseEvaluation(lost, found);
    return computeWeightedMatch({
      lost,
      found,
      pairwise: fallbackPairwise,
      analyzedByModel: "deterministic-fallback",
    });
  }

  const comparisonPayload = {
    lostReport: {
      id: lost.id,
      title: lost.title,
      category: lost.category,
      description: lost.description,
      colors: lost.colors,
      brand: lost.brand,
      model: lost.model,
      distinctiveCharacteristics: lost.distinctiveCharacteristics,
      imageIntelligence: lost.imageIntelligence ?? null,
    },
    foundReport: {
      id: found.id,
      title: found.title,
      category: found.category,
      description: found.description,
      colors: found.colors,
      brand: found.brand,
      model: found.model,
      distinctiveCharacteristics: found.distinctiveCharacteristics,
      imageIntelligence: found.imageIntelligence ?? null,
    },
  };

  const parts: GeminiPartInput[] = [
    {
      text: `Compare these two reports strictly based on provided evidence and attached photos (if any):\n${JSON.stringify(
        comparisonPayload,
        null,
        2
      )}`,
    },
  ];

  lost.images?.slice(0, 1).forEach((img) => {
    parts.push({ text: "Lost report image:" });
    parts.push({
      inlineData: { mimeType: img.mimeType, data: img.base64Data },
    });
  });

  found.images?.slice(0, 1).forEach((img) => {
    parts.push({ text: "Found report image:" });
    parts.push({
      inlineData: { mimeType: img.mimeType, data: img.base64Data },
    });
  });

  try {
    const raw = await gateway.generateStructuredJson<unknown>({
      systemInstruction: MATCHING_SYSTEM_INSTRUCTION,
      parts,
      responseSchema: PAIRWISE_MATCH_SCHEMA,
      temperature: 0.1,
    });
    const parsed = geminiPairwiseMatchOutputSchema.parse(raw);
    return computeWeightedMatch({
      lost,
      found,
      pairwise: parsed,
      analyzedByModel: gateway.getModelName(),
    });
  } catch {
    const fallbackPairwise = deterministicPairwiseEvaluation(lost, found);
    return computeWeightedMatch({
      lost,
      found,
      pairwise: fallbackPairwise,
      analyzedByModel: "deterministic-fallback-after-error",
    });
  }
}
