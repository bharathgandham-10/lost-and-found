import "server-only";

import type { Schema } from "@google/genai";
import {
  defaultGeminiGateway,
  type GeminiGateway,
  Type,
} from "@/lib/server/ai/gemini-client";
import { z } from "zod";

export interface VerificationQuestionItem {
  id: string;
  prompt: string;
  hint?: string;
}

export interface GeneratedVerificationChallenge {
  questions: VerificationQuestionItem[];
  expectedFacts: string[];
  expectedKeywords: string[];
  generatedByModel: string;
}

export interface VerificationEvaluationResult {
  decision: "verified" | "needs_staff_review" | "rejected";
  confidence: number;
  reasoning: string;
  matchedCriteriaCount: number;
  totalCriteriaCount: number;
  requiresHumanReview: boolean;
  evaluatedByModel: string;
}

const CHALLENGE_GEN_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          prompt: { type: Type.STRING },
          hint: { type: Type.STRING, nullable: true },
        },
        required: ["id", "prompt"],
      },
    },
    expectedFacts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    expectedKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["questions", "expectedFacts", "expectedKeywords"],
};

const challengeGenZod = z.object({
  questions: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        prompt: z.string().trim().min(5).max(300),
        hint: z.string().trim().max(180).nullable().optional(),
      })
    )
    .min(2)
    .max(3),
  expectedFacts: z.array(z.string().trim().min(1)).min(1).max(8),
  expectedKeywords: z.array(z.string().trim().min(2)).min(1).max(16),
});

const EVAL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    decision: {
      type: Type.STRING,
      enum: ["verified", "needs_staff_review", "rejected"],
    },
    confidence: { type: Type.NUMBER },
    matchedCriteriaCount: { type: Type.NUMBER },
    totalCriteriaCount: { type: Type.NUMBER },
    reasoning: { type: Type.STRING },
  },
  required: [
    "decision",
    "confidence",
    "matchedCriteriaCount",
    "totalCriteriaCount",
    "reasoning",
  ],
};

const evalZod = z.object({
  decision: z.enum(["verified", "needs_staff_review", "rejected"]),
  confidence: z.number().min(0).max(100),
  matchedCriteriaCount: z.number().int().min(0),
  totalCriteriaCount: z.number().int().min(1),
  reasoning: z.string().trim().min(5).max(500),
});

const GEN_SYSTEM_INSTRUCTION = `You are the Ownership Verification Agent for "The Lost & Found Detective".
Generate 2 to 3 private ownership verification questions using ONLY the original reporter's hidden/private details.
CRITICAL SECURITY RULES:
1. NEVER reveal, hint at, or quote the hidden answer inside the question prompt or hint! (e.g., if hidden detail is "Redwood sticker and initials A.R.", ask "Describe any sticker or engraved initials on the item", NOT "What initials besides A.R. are on it?").
2. Keep questions open-ended enough that a guesser cannot succeed by luck, yet clear for the real owner.
3. Extract concise expectedFacts and lowercase expectedKeywords for grading.`;

const EVAL_SYSTEM_INSTRUCTION = `You are the Ownership Verification Grading Agent.
Grade a claimant's submitted answers strictly against the private expectedFacts from the original reporter.
CRITICAL SECURITY RULES:
1. NEVER approve ownership ("verified") unless the claimant explicitly provides specific matching proof across the private facts.
2. NEVER treat an AI match similarity score as proof of ownership.
3. If answers are vague, generic, partially right/partially wrong, or suspicious, return "needs_staff_review" with confidence < 75 so human campus staff inspect IDs.
4. Only return "verified" when confidence >= 80 and specific distinctive facts genuinely match.`;

function tokenizeKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9.\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    )
  ).slice(0, 14);
}

export async function generateVerificationChallenge(
  params: {
    category: string;
    title: string;
    hiddenVerificationTrait: string;
    brand?: string | null;
    colors?: string[];
  },
  gateway: GeminiGateway = defaultGeminiGateway
): Promise<GeneratedVerificationChallenge> {
  const hidden = params.hiddenVerificationTrait.trim();
  const fallbackKeywords = tokenizeKeywords(
    `${hidden} ${params.brand ?? ""} ${(params.colors ?? []).join(" ")}`
  );

  const fallback: GeneratedVerificationChallenge = {
    questions: [
      {
        id: "q-1",
        prompt:
          "Describe a specific hidden marking, sticker, engraving, or inner item that proves ownership.",
        hint: "Provide exact details not visible in public summaries.",
      },
      {
        id: "q-2",
        prompt: `State the primary color(s)${
          params.brand ? ", brand/model," : ""
        } and exact building or room where the ${params.category} item was misplaced.`,
      },
    ],
    expectedFacts: hidden ? [hidden] : [`${params.title} identifying details`],
    expectedKeywords:
      fallbackKeywords.length > 0 ? fallbackKeywords : ["campus"],
    generatedByModel: "deterministic-fallback",
  };

  if (!gateway.isConfigured() || !hidden) {
    return fallback;
  }

  try {
    const raw = await gateway.generateStructuredJson<unknown>({
      systemInstruction: GEN_SYSTEM_INSTRUCTION,
      parts: [
        {
          text: `Create blind ownership verification questions for this found item:\n${JSON.stringify(
            {
              category: params.category,
              generalItemType: params.title,
              privateReporterDetails: hidden,
              privateBrand: params.brand ?? null,
              privateColors: params.colors ?? [],
            },
            null,
            2
          )}`,
        },
      ],
      responseSchema: CHALLENGE_GEN_SCHEMA,
      temperature: 0.1,
    });

    const parsed = challengeGenZod.parse(raw);

    // Security guard: ensure no expectedKeyword of length >= 4 leaked verbatim into question prompts
    const leaked = parsed.questions.some((q) =>
      parsed.expectedKeywords.some(
        (kw) =>
          kw.length >= 4 &&
          q.prompt.toLowerCase().includes(kw.toLowerCase()) &&
          !params.category.toLowerCase().includes(kw.toLowerCase())
      )
    );

    if (leaked) {
      return fallback;
    }

    return {
      questions: parsed.questions.map((q, idx) => ({
        id: q.id || `q-${idx + 1}`,
        prompt: q.prompt,
        hint: q.hint ?? undefined,
      })),
      expectedFacts: parsed.expectedFacts,
      expectedKeywords: parsed.expectedKeywords.map((k) => k.toLowerCase()),
      generatedByModel: gateway.getModelName(),
    };
  } catch {
    return fallback;
  }
}

export async function evaluateVerificationSubmission(
  params: {
    questions: VerificationQuestionItem[];
    expectedFacts: string[];
    expectedKeywords: string[];
    submittedAnswers: Record<string, string>;
    attemptCountAfterSubmit: number;
    maxAttempts: number;
    isSuspiciousCase?: boolean;
    matchConfidenceScore?: number;
  },
  gateway: GeminiGateway = defaultGeminiGateway
): Promise<VerificationEvaluationResult> {
  // Security rule: Suspicious cases ALWAYS require human/admin review
  if (params.isSuspiciousCase) {
    return {
      decision: "needs_staff_review",
      confidence: 35,
      reasoning:
        "Report is flagged for integrity review; human staff inspection is mandatory regardless of answers.",
      matchedCriteriaCount: 0,
      totalCriteriaCount: Math.max(1, params.expectedFacts.length),
      requiresHumanReview: true,
      evaluatedByModel: "security-policy-gate",
    };
  }

  const combinedAnswer = Object.values(params.submittedAnswers)
    .join(" ")
    .toLowerCase()
    .trim();

  const deterministicEvaluate = (): VerificationEvaluationResult => {
    const kws = params.expectedKeywords;
    const matched = kws.filter((kw) => combinedAnswer.includes(kw.toLowerCase()));
    const ratio = kws.length > 0 ? matched.length / kws.length : 0;

    if (ratio >= 0.45 && matched.length >= 1) {
      return {
        decision: "verified",
        confidence: Math.min(96, Math.round(76 + ratio * 20)),
        reasoning:
          "Claimant answers explicitly matched private identifying traits supplied by the original reporter.",
        matchedCriteriaCount: matched.length,
        totalCriteriaCount: Math.max(1, kws.length),
        requiresHumanReview: false,
        evaluatedByModel: "deterministic-fallback",
      };
    }

    if (
      params.attemptCountAfterSubmit >= params.maxAttempts ||
      (ratio >= 0.2 && matched.length >= 1)
    ) {
      return {
        decision: "needs_staff_review",
        confidence: 48,
        reasoning:
          params.attemptCountAfterSubmit >= params.maxAttempts
            ? "Maximum automated attempts reached; escalated to campus staff for in-person ID verification."
            : "Partial match detected with uncertainty; routed to campus staff for human review.",
        matchedCriteriaCount: matched.length,
        totalCriteriaCount: Math.max(1, kws.length),
        requiresHumanReview: true,
        evaluatedByModel: "deterministic-fallback",
      };
    }

    return {
      decision: "rejected",
      confidence: 24,
      reasoning:
        "Submitted answers did not establish private ownership details. One retry remains.",
      matchedCriteriaCount: matched.length,
      totalCriteriaCount: Math.max(1, kws.length),
      requiresHumanReview: false,
      evaluatedByModel: "deterministic-fallback",
    };
  };

  if (!gateway.isConfigured() || params.expectedFacts.length === 0) {
    return deterministicEvaluate();
  }

  try {
    const raw = await gateway.generateStructuredJson<unknown>({
      systemInstruction: EVAL_SYSTEM_INSTRUCTION,
      parts: [
        {
          text: `Grade these claimant answers against private expected facts (Note: matchConfidenceScore=${
            params.matchConfidenceScore ?? "unknown"
          } MUST NOT be used to approve ownership):\n${JSON.stringify(
            {
              questions: params.questions,
              privateExpectedFacts: params.expectedFacts,
              submittedAnswers: params.submittedAnswers,
              attemptNumber: params.attemptCountAfterSubmit,
              maxAttempts: params.maxAttempts,
            },
            null,
            2
          )}`,
        },
      ],
      responseSchema: EVAL_SCHEMA,
      temperature: 0.05,
    });

    const parsed = evalZod.parse(raw);

    // Security policy enforcement: uncertain (< 80) or exhausted attempts cannot auto-verify
    let decision = parsed.decision;
    if (decision === "verified" && parsed.confidence < 80) {
      decision = "needs_staff_review";
    }
    if (
      decision === "rejected" &&
      params.attemptCountAfterSubmit >= params.maxAttempts
    ) {
      decision = "needs_staff_review";
    }

    return {
      decision,
      confidence: Math.round(parsed.confidence),
      reasoning: parsed.reasoning,
      matchedCriteriaCount: parsed.matchedCriteriaCount,
      totalCriteriaCount: parsed.totalCriteriaCount,
      requiresHumanReview: decision === "needs_staff_review",
      evaluatedByModel: gateway.getModelName(),
    };
  } catch {
    return deterministicEvaluate();
  }
}
