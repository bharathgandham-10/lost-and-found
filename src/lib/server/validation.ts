import "server-only";

import { z } from "zod";

export const CATEGORY_ENUM = z.enum([
  "electronics",
  "accessories",
  "documents",
  "bags",
  "keys",
  "clothing",
  "other",
]);

export const REPORT_STATUS_ENUM = z.enum([
  "open",
  "matched",
  "claimed",
  "recovered",
  "archived",
  "flagged",
]);

export const MATCH_STATUS_ENUM = z.enum([
  "suggested",
  "verification_in_progress",
  "verified",
  "needs_staff_review",
  "rejected",
  "recovered",
]);

export const RECOVERY_STATUS_ENUM = z.enum([
  "awaiting_schedule",
  "scheduled",
  "completed",
  "cancelled",
]);

export const geoLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().min(3).max(200),
  building: z.string().trim().max(120).optional(),
  placeId: z.string().trim().max(120).optional(),
  radiusMeters: z.number().min(10).max(5000).default(150),
});

export const registerSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(2).max(80),
  campusId: z.string().trim().max(40).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80).optional(),
    phoneNumber: z.string().trim().max(30).optional(),
    campusId: z.string().trim().max(40).optional(),
    fcmToken: z.string().trim().min(10).max(512).optional(),
    notificationPrefs: z
      .object({
        pushEnabled: z.boolean(),
        emailFallback: z.boolean(),
      })
      .optional(),
  })
  .strict();

export const createLostReportSchema = z.object({
  title: z.string().trim().min(3).max(140),
  category: CATEGORY_ENUM,
  description: z.string().trim().min(10).max(2000),
  color: z.string().trim().min(2).max(100),
  brand: z.string().trim().max(80).optional().default(""),
  location: geoLocationSchema,
  eventTimestamp: z.string().datetime({ offset: true }),
  additionalIdentifyingInfo: z.string().trim().max(1000).optional().default(""),
  imageUrls: z.array(z.string().trim().min(1).max(1000)).max(3).default([]),
});

export const createFoundReportSchema = z.object({
  title: z.string().trim().min(3).max(140),
  category: CATEGORY_ENUM,
  description: z.string().trim().min(10).max(2000),
  color: z.string().trim().min(2).max(100),
  brand: z.string().trim().max(80).optional().default(""),
  location: geoLocationSchema,
  eventTimestamp: z.string().datetime({ offset: true }),
  custodyType: z.enum(["finder_held", "venue_desk"]),
  venueName: z.string().trim().max(160).optional(),
  hiddenVerificationTrait: z.string().trim().min(3).max(1000),
  imageUrls: z.array(z.string().trim().min(1).max(1000)).max(3).default([]),
});

export const updateReportSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    color: z.string().trim().min(2).max(100).optional(),
    brand: z.string().trim().max(80).optional(),
    location: geoLocationSchema.optional(),
    status: REPORT_STATUS_ENUM.optional(),
    flagReason: z.string().trim().max(400).optional(),
  })
  .strict();

export const listReportsQuerySchema = z.object({
  type: z.enum(["lost", "found", "all"]).default("all"),
  category: CATEGORY_ENUM.optional(),
  status: REPORT_STATUS_ENUM.optional(),
  mine: z.enum(["true", "false"]).optional(),
  search: z.string().trim().max(120).optional(),
  includeDemo: z.enum(["true", "false"]).default("false"),
  cursor: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createMatchSchema = z.object({
  lostReportId: z.string().trim().min(3).max(120),
  foundReportId: z.string().trim().min(3).max(120),
  score: z.number().min(0).max(100),
  scoreBreakdown: z.object({
    visual: z.number().min(0).max(100),
    semantic: z.number().min(0).max(100),
    spatial: z.number().min(0).max(100),
    temporal: z.number().min(0).max(100),
  }),
  rationale: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
});

export const updateMatchSchema = z.object({
  status: MATCH_STATUS_ENUM,
  reasoning: z.string().trim().max(500).optional(),
});

export const createVerificationChallengeSchema = z.object({
  matchId: z.string().trim().min(3).max(120),
  questions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        prompt: z.string().trim().min(5).max(300),
        hint: z.string().trim().max(200).optional(),
        expectedKeywords: z.array(z.string().trim().min(1).max(60)).min(1).max(12),
      })
    )
    .min(1)
    .max(4),
});

export const submitVerificationAnswersSchema = z.object({
  answers: z.record(z.string().min(1), z.string().trim().min(1).max(1000)),
});

export const scheduleRecoverySchema = z.object({
  matchId: z.string().trim().min(3).max(120),
  handoffMode: z.enum(["venue_desk", "safe_meetup"]),
  meetingLocation: z.string().trim().min(3).max(200),
  scheduledWindowLabel: z.string().trim().min(3).max(120),
});

export const completeRecoverySchema = z.object({
  handoffCode: z.string().trim().min(4).max(20),
});

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateImageSignature(
  buffer: Buffer,
  declaredMime: string
): { valid: boolean; reason?: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(declaredMime)) {
    return {
      valid: false,
      reason: "Unsupported image format. Allowed types: JPEG, PNG, WEBP.",
    };
  }
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      reason: "Image file size must be between 1 byte and 5 MB.",
    };
  }

  // Magic-byte verification prevents spoofed extensions/MIME types
  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";

  if (
    (declaredMime === "image/jpeg" && !isJpeg) ||
    (declaredMime === "image/png" && !isPng) ||
    (declaredMime === "image/webp" && !isWebp)
  ) {
    return {
      valid: false,
      reason: "File contents do not match the declared image MIME type.",
    };
  }

  return { valid: true };
}
