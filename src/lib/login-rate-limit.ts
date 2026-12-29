type AttemptBucket = {
  count: number;
  resetAt: number;
};

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const buckets = new Map<string, AttemptBucket>();

function keyFor(kind: "email" | "ip", value: string): string {
  return `${kind}:${value.trim().toLowerCase()}`;
}

function readBucket(key: string, now: number): AttemptBucket {
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    const fresh = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, fresh);
    return fresh;
  }
  return current;
}

export function loginRateLimitStatus(email: string, ip: string): {
  limited: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const emailBucket = readBucket(keyFor("email", email || "unknown"), now);
  const ipBucket = readBucket(keyFor("ip", ip || "unknown"), now);
  const limited = emailBucket.count >= MAX_FAILURES || ipBucket.count >= MAX_FAILURES;
  const retryAfterSec = Math.max(
    1,
    Math.ceil((Math.max(emailBucket.resetAt, ipBucket.resetAt) - now) / 1000),
  );
  return { limited, retryAfterSec };
}

export function recordLoginFailure(email: string, ip: string): void {
  const now = Date.now();
  for (const key of [keyFor("email", email || "unknown"), keyFor("ip", ip || "unknown")]) {
    const bucket = readBucket(key, now);
    bucket.count += 1;
    buckets.set(key, bucket);
  }
}

export function clearLoginFailures(email: string, ip: string): void {
  buckets.delete(keyFor("email", email || "unknown"));
  buckets.delete(keyFor("ip", ip || "unknown"));
}

export function resetLoginRateLimitForTests(): void {
  buckets.clear();
}
