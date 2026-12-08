import { describe, expect, it } from "vitest";
import { runDescriptionExtractionAgent } from "@/lib/server/ai/description-extraction";
import {
  type GeminiGateway,
  type GeminiStructuredRequest,
  withRetry,
} from "@/lib/server/ai/gemini-client";
import { runImageIntelligenceAgent } from "@/lib/server/ai/image-intelligence";
import {
  type ComparableReport,
  computeWeightedMatch,
  HEURISTIC_CONFIDENCE_DISCLAIMER,
  runMatchingAgent,
} from "@/lib/server/ai/matching-agent";
import {
  clearRateLimitBuckets,
  enforceRateLimit,
} from "@/lib/server/rate-limit";
import {
  analyzeReportWithAgents,
  clearAiAnalysisCache,
  resolveImagePayloads,
} from "@/lib/server/ai/pipeline";

function createMockGateway(
  handler: (req: GeminiStructuredRequest) => unknown,
  configured = true
): GeminiGateway {
  return {
    isConfigured: () => configured,
    getModelName: () => "gemini-2.5-flash-test",
    async generateStructuredJson<T>(req: GeminiStructuredRequest): Promise<T> {
      return handler(req) as T;
    },
  };
}

const LIBRARY_LOC = {
  lat: 37.8719,
  lng: -122.2585,
  label: "Main Science Library — 2nd Floor",
  building: "Main Science Library",
  radiusMeters: 150,
};

const ENG_LOC = {
  lat: 37.8742,
  lng: -122.2571,
  label: "Engineering Hall — Room 204",
  building: "Engineering Hall",
  radiusMeters: 100,
};

describe("Image Intelligence Agent", () => {
  it("returns null when no images are attached without inventing attributes", async () => {
    const gateway = createMockGateway(() => {
      throw new Error("Should not call Gemini without images");
    });

    const result = await runImageIntelligenceAgent({ images: [] }, gateway);
    expect(result).toBeNull();
  });

  it("extracts structured visual attributes, limitations, and nullable brand/model", async () => {
    const gateway = createMockGateway(() => ({
      category: "accessories",
      subcategory: "insulated water bottle",
      colors: ["Navy Blue", "Black"],
      brand: "Hydro Flask",
      model: null,
      distinctiveVisualFeatures: [
        "Green pine tree park sticker near bottom rim",
        "Small dent on lower left edge",
      ],
      visibleTextRedacted: true,
      qualityScore: 78,
      qualityLimitations: ["glare_or_reflection"],
      visualSummary:
        "Matte navy insulated bottle with black straw cap, outdoor tree sticker, and minor lower dent.",
    }));

    const result = await runImageIntelligenceAgent(
      {
        images: [{ mimeType: "image/jpeg", base64Data: "ZmFrZQ==" }],
        contextHint: "Water bottle",
      },
      gateway
    );

    expect(result).not.toBeNull();
    expect(result?.category).toBe("accessories");
    expect(result?.brand).toBe("Hydro Flask");
    expect(result?.model).toBeNull();
    expect(result?.qualityLimitations).toContain("glare_or_reflection");
    expect(result?.visibleTextRedacted).toBe(true);
  });
});

describe("Description Extraction Agent", () => {
  it("normalizes spelling and extracts distinctive traits via Gemini structured output", async () => {
    const gateway = createMockGateway(() => ({
      category: "accessories",
      normalizedTitle: "Navy Hydro Flask 32oz Bottle",
      normalizedDescription:
        "Matte navy insulated bottle left near the library window with a Redwood sticker.",
      colors: ["Navy Blue"],
      brand: "Hydro Flask",
      model: "32oz Wide Mouth",
      material: "Stainless Steel",
      distinctiveCharacteristics: [
        "Redwood National Park sticker",
        "Scratched initials A.R. on bottom",
      ],
      searchKeywords: ["hydro", "flask", "navy", "redwood", "bottle"],
      spellingNormalizations: [
        { original: "hydroflask", normalized: "Hydro Flask" },
      ],
    }));

    const { output, usedFallback } = await runDescriptionExtractionAgent(
      {
        title: "Navy hydroflask 32oz",
        description:
          "Matte navy bottle left near library window with Redwood sticker and scratched initials A.R.",
        category: "accessories",
        color: "Navy",
      },
      gateway
    );

    expect(usedFallback).toBe(false);
    expect(output.brand).toBe("Hydro Flask");
    expect(output.spellingNormalizations).toHaveLength(1);
    expect(output.distinctiveCharacteristics).toContain(
      "Redwood National Park sticker"
    );
  });

  it("falls back safely when Gemini is unconfigured and never invents unmentioned brand", async () => {
    const gateway = createMockGateway(() => ({}), false);

    const { output, usedFallback } = await runDescriptionExtractionAgent(
      {
        title: "Black backpak",
        description: "Plain black canvas bag left near North Plaza bench.",
        category: "bags",
        color: "Black",
      },
      gateway
    );

    expect(usedFallback).toBe(true);
    expect(output.normalizedTitle).toBe("Black backpack");
    expect(output.brand).toBeNull();
    expect(output.model).toBeNull();
  });
});

describe("Lost and Found Matching Agent (Weighted Algorithm)", () => {
  it("excludes incompatible item categories with score 0", async () => {
    const lostLaptop: ComparableReport = {
      id: "lost-elec-1",
      type: "lost",
      title: "Space Gray MacBook Air",
      category: "electronics",
      description: "13-inch laptop in dark sleeve.",
      colors: ["Space Gray"],
      brand: "Apple",
      model: "MacBook Air",
      distinctiveCharacteristics: ["Robotics club sticker on lid"],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T14:00:00.000Z",
    };

    const foundBag: ComparableReport = {
      id: "found-bag-1",
      type: "found",
      title: "Dark Gray Backpack",
      category: "bags",
      description: "Found dark gray backpack near library entrance.",
      colors: ["Dark Gray"],
      brand: "North Face",
      model: null,
      distinctiveCharacteristics: ["Robotics keychain"],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T16:00:00.000Z",
    };

    const match = await runMatchingAgent(
      lostLaptop,
      foundBag,
      createMockGateway(() => {
        throw new Error("Should skip Gemini on incompatible categories");
      })
    );

    expect(match.confidenceScore).toBe(0);
    expect(match.recommendedNextAction).toBe("dismiss_incompatible");
    expect(match.conflictingAttributes[0]).toContain("Incompatible item categories");
  });

  it("caps generic color + category + location matches below threshold so they are never treated as proof", async () => {
    const lostGenericBottle: ComparableReport = {
      id: "lost-gen-1",
      type: "lost",
      title: "Black Water Bottle",
      category: "accessories",
      description: "Lost a black water bottle in the library.",
      colors: ["Black"],
      brand: null,
      model: null,
      distinctiveCharacteristics: [],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T10:00:00.000Z",
    };

    const foundGenericBottle: ComparableReport = {
      id: "found-gen-1",
      type: "found",
      title: "Black Reusable Bottle",
      category: "accessories",
      description: "Found a black bottle on 2nd floor table.",
      colors: ["Black"],
      brand: null,
      model: null,
      distinctiveCharacteristics: [],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T12:00:00.000Z",
    };

    const gateway = createMockGateway(() => ({
      imageSimilarityScore: 40,
      distinctiveMatchScore: 15,
      brandModelMatchScore: 20,
      colorCategoryMatchScore: 95,
      matchingAttributes: ["Category: accessories", "Color: Black"],
      conflictingAttributes: ["No distinctive features or brand available"],
      explanation: "Both items are black bottles in the same building.",
    }));

    const match = await runMatchingAgent(
      lostGenericBottle,
      foundGenericBottle,
      gateway
    );

    expect(match.confidenceScore).toBeLessThanOrEqual(48);
    expect(match.recommendedNextAction).toBe("monitor_for_more_evidence");
    expect(match.isHeuristicScoreOnly).toBe(true);
    expect(match.confidenceDisclaimer).toBe(HEURISTIC_CONFIDENCE_DISCLAIMER);
    expect(match.explanation.toLowerCase()).toContain("not proof");
  });

  it("produces high explainable confidence when distinctive traits + brand + visual features align", async () => {
    const lostBottle: ComparableReport = {
      id: "lost-101",
      type: "lost",
      title: "Navy Hydro Flask 32oz",
      category: "accessories",
      description:
        "Matte navy insulated bottle with Redwood National Park sticker and scratched initials A.R.",
      colors: ["Navy Blue", "Black"],
      brand: "Hydro Flask",
      model: "32oz",
      distinctiveCharacteristics: [
        "Redwood National Park sticker",
        "Scratched initials A.R.",
        "Black straw lid",
      ],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T14:00:00.000Z",
    };

    const foundBottle: ComparableReport = {
      id: "found-201",
      type: "found",
      title: "Dark Blue Metal Water Bottle",
      category: "accessories",
      description:
        "Dark blue Hydro Flask found in library commons with Redwood sticker and A.R. scratched on bottom.",
      colors: ["Dark Blue", "Black"],
      brand: "Hydro Flask",
      model: "32oz",
      distinctiveCharacteristics: [
        "Redwood tree sticker",
        "Initials A.R. on bottom rim",
        "Flip straw cap",
      ],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T17:00:00.000Z",
    };

    const gateway = createMockGateway(() => ({
      imageSimilarityScore: 92,
      distinctiveMatchScore: 95,
      brandModelMatchScore: 96,
      colorCategoryMatchScore: 94,
      matchingAttributes: [
        "Redwood National Park sticker on lower cylinder",
        "Scratched initials A.R. on base",
        "Brand & size: Hydro Flask 32oz",
        "Navy/Dark Blue matte colorway with black straw cap",
      ],
      conflictingAttributes: [],
      explanation:
        "Distinctive Redwood decal, scratched initials A.R., Hydro Flask brand, and location/time evidence strongly align.",
    }));

    const match = await runMatchingAgent(lostBottle, foundBottle, gateway);

    expect(match.lostReportId).toBe("lost-101");
    expect(match.foundReportId).toBe("found-201");
    expect(match.confidenceScore).toBeGreaterThanOrEqual(88);
    expect(match.recommendedNextAction).toBe("request_ownership_verification");
    expect(match.matchingAttributes.length).toBeGreaterThanOrEqual(4);
    expect(match.conflictingAttributes).toHaveLength(0);
    expect(match.isHeuristicScoreOnly).toBe(true);
  });

  it("treats location and time conflicts as supporting penalties without overriding distinctive evidence", () => {
    const lost: ComparableReport = {
      id: "lost-2",
      type: "lost",
      title: "Apple AirPods Pro",
      category: "electronics",
      description: "Olive silicone case with silver carabiner.",
      colors: ["Olive Green"],
      brand: "Apple",
      model: "AirPods Pro",
      distinctiveCharacteristics: ["Olive case", "Silver carabiner"],
      location: LIBRARY_LOC,
      eventTimestamp: "2026-12-07T18:00:00.000Z",
    };

    const found: ComparableReport = {
      id: "found-2",
      type: "found",
      title: "Apple AirPods Pro in Olive Case",
      category: "electronics",
      description: "Found olive silicone earbuds case with silver carabiner.",
      colors: ["Olive Green"],
      brand: "Apple",
      model: "AirPods Pro",
      distinctiveCharacteristics: ["Olive silicone case", "Silver carabiner"],
      location: ENG_LOC,
      eventTimestamp: "2026-12-07T10:00:00.000Z", // 8h earlier
    };

    const result = computeWeightedMatch({
      lost,
      found,
      pairwise: {
        imageSimilarityScore: 86,
        distinctiveMatchScore: 90,
        brandModelMatchScore: 95,
        colorCategoryMatchScore: 90,
        matchingAttributes: ["Apple AirPods Pro", "Olive case + silver carabiner"],
        conflictingAttributes: [],
        explanation: "Distinctive olive case and carabiner match closely.",
      },
      analyzedByModel: "unit-test",
    });

    expect(result.scoreBreakdown.temporal).toBeLessThan(50);
    expect(
      result.conflictingAttributes.some((c) => c.includes("earlier"))
    ).toBe(true);
    expect(result.confidenceScore).toBeGreaterThan(75);
  });
});

describe("Retry & Rate Limiting Infrastructure", () => {
  it("retries transient 429/503 errors with backoff and resolves", async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts++;
        if (attempts < 3) {
          const err = new Error("503 Service Unavailable") as Error & {
            status: number;
          };
          err.status = 503;
          throw err;
        }
        return "ok";
      },
      { maxAttempts: 3, baseDelayMs: 5, timeoutMs: 2000 }
    );

    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("does not retry non-transient 400 errors", async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts++;
          const err = new Error("400 Bad Request") as Error & {
            status: number;
          };
          err.status = 400;
          throw err;
        },
        { maxAttempts: 3, baseDelayMs: 5 }
      )
    ).rejects.toThrow("400 Bad Request");

    expect(attempts).toBe(1);
  });

  it("enforces per-user AI rate limits with 429 Retry-After metadata", () => {
    clearRateLimitBuckets();
    for (let i = 0; i < 3; i++) {
      enforceRateLimit({ key: "user-1:ai", maxRequests: 3, windowMs: 10_000 });
    }

    expect(() =>
      enforceRateLimit({ key: "user-1:ai", maxRequests: 3, windowMs: 10_000 })
    ).toThrow(/Too many AI requests/);
  });

  it("caches repeated report analysis to avoid redundant Gemini API calls", async () => {
    clearAiAnalysisCache();
    let calls = 0;
    const gateway = createMockGateway(() => {
      calls++;
      return {
        category: "accessories",
        normalizedTitle: "Blue Bottle",
        normalizedDescription: "Blue insulated bottle.",
        colors: ["Blue"],
        brand: null,
        model: null,
        material: null,
        distinctiveCharacteristics: [],
        searchKeywords: ["blue", "bottle"],
        spellingNormalizations: [],
      };
    });

    const input = {
      title: "Blue Bottle",
      description: "Blue insulated bottle.",
      category: "accessories" as const,
      imageUrls: [],
    };

    await analyzeReportWithAgents(input, gateway);
    await analyzeReportWithAgents(input, gateway);
    expect(calls).toBe(1);
  });

  it("ignores unsafe or path-traversal storage URLs in resolveImagePayloads", async () => {
    const payloads = await resolveImagePayloads([
      "uploads/found/u1/../../secrets.json",
      "https://evil.example.com/image.png",
      "/api/uploads/file?path=private%2Fconfig.json",
    ]);
    expect(payloads).toEqual([]);
  });
});
