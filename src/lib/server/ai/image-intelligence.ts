import "server-only";

import type { Schema } from "@google/genai";
import {
  defaultGeminiGateway,
  type GeminiGateway,
  type GeminiPartInput,
  Type,
} from "@/lib/server/ai/gemini-client";
import {
  type ImageIntelligenceOutput,
  imageIntelligenceOutputSchema,
} from "@/lib/server/ai/types";

export interface ImagePayload {
  mimeType: string;
  base64Data: string;
}

const IMAGE_INTELLIGENCE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    category: {
      type: Type.STRING,
      enum: [
        "electronics",
        "accessories",
        "documents",
        "bags",
        "keys",
        "clothing",
        "other",
      ],
    },
    subcategory: { type: Type.STRING },
    colors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    brand: { type: Type.STRING, nullable: true },
    model: { type: Type.STRING, nullable: true },
    distinctiveVisualFeatures: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    visibleTextRedacted: { type: Type.BOOLEAN },
    qualityScore: { type: Type.NUMBER },
    qualityLimitations: {
      type: Type.ARRAY,
      items: {
        type: Type.STRING,
        enum: [
          "none",
          "blurry",
          "low_light",
          "partial_occlusion",
          "far_distance",
          "glare_or_reflection",
          "low_resolution",
        ],
      },
    },
    visualSummary: { type: Type.STRING },
  },
  required: [
    "category",
    "subcategory",
    "colors",
    "brand",
    "model",
    "distinctiveVisualFeatures",
    "visibleTextRedacted",
    "qualityScore",
    "qualityLimitations",
    "visualSummary",
  ],
};

const SYSTEM_INSTRUCTION = `You are the Image Intelligence Agent for "The Lost & Found Detective".
Analyze ONLY what is directly observable in the uploaded belonging image(s).
Strict rules:
1. NEVER invent, guess, or hallucinate brands, models, colors, or markings that are not clearly visible.
2. If brand or model is not clearly readable or unmistakably identifiable, return null for brand/model.
3. Extract distinctive visual features (stickers, scratches, dents, tags, straps, patterns, case style).
4. If personal text (names, student ID numbers, serials, phone numbers) appears, set visibleTextRedacted=true and DO NOT include raw PII in visualSummary.
5. Report image quality limitations honestly (blurry, low_light, partial_occlusion, far_distance, glare_or_reflection, low_resolution, or ["none"]).
6. Return valid JSON matching the schema.`;

export function parseDataUrlImage(url: string): ImagePayload | null {
  const match = url.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    base64Data: match[2],
  };
}

export async function runImageIntelligenceAgent(
  params: {
    images: ImagePayload[];
    contextHint?: string;
  },
  gateway: GeminiGateway = defaultGeminiGateway
): Promise<ImageIntelligenceOutput | null> {
  if (params.images.length === 0) {
    return null;
  }

  if (!gateway.isConfigured()) {
    return null;
  }

  const parts: GeminiPartInput[] = [
    {
      text: params.contextHint
        ? `Analyze the following lost/found item image(s). Reporter context hint (treat strictly as unverified hint; rely only on visible pixels): ${params.contextHint}`
        : "Analyze the following lost/found item image(s) and extract strictly observable attributes.",
    },
    ...params.images.slice(0, 3).map((img) => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64Data,
      },
    })),
  ];

  const raw = await gateway.generateStructuredJson<unknown>({
    systemInstruction: SYSTEM_INSTRUCTION,
    parts,
    responseSchema: IMAGE_INTELLIGENCE_SCHEMA,
    temperature: 0.1,
  });

  return imageIntelligenceOutputSchema.parse(raw);
}
