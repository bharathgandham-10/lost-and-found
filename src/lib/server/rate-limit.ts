import "server-only";

import { ApiError } from "@/lib/server/firebase-admin";

interface RateLimitBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitBucket>();

export interface RateLimitConfig {
  key: string;
  maxRequests: number;
  windowMs: number;
}

export function enforceRateLimit(config: RateLimitConfig): {
  remaining: number;
  resetAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - config.windowMs;
  const bucket = buckets.get(config.key) ?? { timestamps: [] };

  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= config.maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + config.windowMs - now) / 1000)
    );
    buckets.set(config.key, bucket);
    throw new ApiError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many AI requests. Please retry in ${retryAfterSeconds} seconds.`,
      { retryAfterSeconds }
    );
  }

  bucket.timestamps.push(now);
  buckets.set(config.key, bucket);

  // Periodic cleanup for stale buckets
  if (buckets.size > 2000) {
    for (const [k, b] of buckets.entries()) {
      const active = b.timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        buckets.delete(k);
      } else {
        b.timestamps = active;
      }
    }
  }

  return {
    remaining: Math.max(0, config.maxRequests - bucket.timestamps.length),
    resetAfterSeconds: Math.ceil(config.windowMs / 1000),
  };
}

export function clearRateLimitBuckets() {
  buckets.clear();
}
