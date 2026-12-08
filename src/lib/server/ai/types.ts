import { z } from "zod";
import { CATEGORY_ENUM } from "@/lib/server/validation";

export const IMAGE_LIMITATION_ENUM = z.enum([
  "none",
  "blurry",
  "low_light",
  "partial_occlusion",
  "far_distance",
  "glare_or_reflection",
  "low_resolution",
]);

export const imageIntelligenceOutputSchema = z.object({
  category: CATEGORY_ENUM,
  subcategory: z.string().trim().min(1).max(80),
  colors: z.array(z.string().trim().min(1).max(40)).max(6),
  brand: z.string().trim().max(80).nullable(),
  model: z.string().trim().max(80).nullable(),
  distinctiveVisualFeatures: z
    .array(z.string().trim().min(1).max(160))
    .max(10),
  visibleTextRedacted: z.boolean(),
  qualityScore: z.number().min(0).max(100),
  qualityLimitations: z.array(IMAGE_LIMITATION_ENUM).min(1).max(6),
  visualSummary: z.string().trim().min(5).max(400),
});

export type ImageIntelligenceOutput = z.infer<
  typeof imageIntelligenceOutputSchema
>;

export const descriptionExtractionOutputSchema = z.object({
  category: CATEGORY_ENUM,
  normalizedTitle: z.string().trim().min(2).max(140),
  normalizedDescription: z.string().trim().min(5).max(1200),
  colors: z.array(z.string().trim().min(1).max(40)).max(6),
  brand: z.string().trim().max(80).nullable(),
  model: z.string().trim().max(80).nullable(),
  material: z.string().trim().max(60).nullable(),
  distinctiveCharacteristics: z
    .array(z.string().trim().min(1).max(160))
    .max(12),
  searchKeywords: z.array(z.string().trim().min(1).max(50)).max(15),
  spellingNormalizations: z
    .array(
      z.object({
        original: z.string().trim(),
        normalized: z.string().trim(),
      })
    )
    .max(10),
});

export type DescriptionExtractionOutput = z.infer<
  typeof descriptionExtractionOutputSchema
>;

export const geminiPairwiseMatchOutputSchema = z.object({
  imageSimilarityScore: z.number().min(0).max(100),
  distinctiveMatchScore: z.number().min(0).max(100),
  brandModelMatchScore: z.number().min(0).max(100),
  colorCategoryMatchScore: z.number().min(0).max(100),
  matchingAttributes: z.array(z.string().trim().min(1).max(160)).max(12),
  conflictingAttributes: z.array(z.string().trim().min(1).max(160)).max(12),
  explanation: z.string().trim().min(10).max(600),
});

export type GeminiPairwiseMatchOutput = z.infer<
  typeof geminiPairwiseMatchOutputSchema
>;

export type RecommendedNextAction =
  | "request_ownership_verification"
  | "staff_manual_review"
  | "monitor_for_more_evidence"
  | "dismiss_incompatible";

export interface WeightedMatchResult {
  lostReportId: string;
  foundReportId: string;
  confidenceScore: number;
  isHeuristicScoreOnly: true;
  confidenceDisclaimer: string;
  scoreBreakdown: {
    visual: number;
    distinctive: number;
    brandModel: number;
    colorCategory: number;
    spatial: number;
    temporal: number;
  };
  matchingAttributes: string[];
  conflictingAttributes: string[];
  explanation: string;
  recommendedNextAction: RecommendedNextAction;
  analyzedByModel: string;
}

export interface ReportAiAnalysis {
  imageIntelligence: ImageIntelligenceOutput | null;
  descriptionExtraction: DescriptionExtractionOutput;
  analyzedAt: string;
  model: string;
  status: "completed" | "partial_fallback";
}
