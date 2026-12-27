import { NextRequest } from 'next/server';

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 1000;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter keyed by client IP + route.
 * Suitable for single-instance Node.js / Cloud Run containers; swap for Redis in multi-region deployments.
 */
export function checkRateLimit(
  req: NextRequest,
  routeKey: string,
  maxRequests = 30,
  windowMs = 60_000
): RateLimitResult {
  const forwarded = req.headers.get('x-forwarded-for');
  const rawIp = forwarded ? forwarded.split(',')[0].trim() : req.headers.get('x-real-ip') || 'anonymous';
  const bucketKey = `${routeKey}:${rawIp}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  // Prevent unbounded memory growth
  if (buckets.size > MAX_BUCKETS) {
    for (const [key, entry] of buckets.entries()) {
      const fresh = entry.timestamps.filter((t) => t > windowStart);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        entry.timestamps = fresh;
      }
    }
  }

  const entry = buckets.get(bucketKey) ?? { timestamps: [] };
  const recent = entry.timestamps.filter((t) => t > windowStart);

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(bucketKey, { timestamps: recent });
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  recent.push(now);
  buckets.set(bucketKey, { timestamps: recent });
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, maxRequests - recent.length),
  };
}
