interface RateBucket {
  timestamps: number[];
}

const globalForEmailRate = globalThis as typeof globalThis & {
  _cstEmailRateBuckets?: Map<string, RateBucket>;
};

const buckets: Map<string, RateBucket> =
  globalForEmailRate._cstEmailRateBuckets ?? new Map<string, RateBucket>();

if (!globalForEmailRate._cstEmailRateBuckets) {
  globalForEmailRate._cstEmailRateBuckets = buckets;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

/**
 * Sliding-window rate limiter for email sending & verification endpoints.
 */
export function checkEmailRateLimit(options: {
  key: string;
  maxRequests?: number;
  windowMs?: number;
  now?: number;
}): RateLimitResult {
  const maxRequests = Math.max(1, options.maxRequests ?? 25);
  const windowMs = Math.max(1000, options.windowMs ?? 15 * 60 * 1000);
  const now = options.now ?? Date.now();
  const cutoff = now - windowMs;

  const existing = buckets.get(options.key);
  const validTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (validTimestamps.length >= maxRequests) {
    const oldest = validTimestamps[0];
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    buckets.set(options.key, { timestamps: validTimestamps });
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    };
  }

  validTimestamps.push(now);
  buckets.set(options.key, { timestamps: validTimestamps });

  // Opportunistic cleanup so memory remains bounded
  if (buckets.size > 2000) {
    for (const [k, v] of buckets.entries()) {
      if (v.timestamps.length === 0 || v.timestamps[v.timestamps.length - 1] <= cutoff) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - validTimestamps.length),
    resetAt: now + windowMs,
    retryAfterSeconds: 0,
  };
}

export function resetEmailRateLimits(): void {
  buckets.clear();
}
