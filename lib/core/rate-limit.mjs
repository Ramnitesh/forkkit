const buckets = new Map();

function pruneExpired(now) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function getRequestIp(request) {
  const forwarded = request?.headers?.get?.("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 128);

  const realIp = request?.headers?.get?.("cf-connecting-ip");
  if (realIp) return realIp.trim().slice(0, 128);

  return "unknown";
}

export function consumeFixedWindow({
  key,
  limit,
  windowMs,
  now = Date.now(),
}) {
  pruneExpired(now);

  const existing = buckets.get(key);
  const bucket =
    existing && existing.resetAt > now
      ? existing
      : { count: 0, resetAt: now + windowMs };

  bucket.count += 1;
  buckets.set(key, bucket);

  const remaining = Math.max(0, limit - bucket.count);
  return {
    allowed: bucket.count <= limit,
    remaining,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((bucket.resetAt - now) / 1000),
    ),
  };
}

export function resetRateLimits() {
  buckets.clear();
}

export function isRateLimitTableMissing(error) {
  return (
    error?.code === "42P01" ||
    /relation ["`]?auth_rate_limits["`]? does not exist/i.test(
      error?.message || "",
    )
  );
}

export async function consumeDistributedFixedWindow({
  db,
  key,
  limit,
  windowMs,
  now = Date.now(),
}) {
  const windowStartMs =
    Math.floor(now / windowMs) * windowMs;
  const resetAtMs = windowStartMs + windowMs;

  try {
    await db.query(
      `DELETE FROM auth_rate_limits WHERE "expiresAt" <= NOW()`,
    );

    const { rows } = await db.query(
      `
        INSERT INTO auth_rate_limits (
          key,
          "windowStart",
          count,
          "expiresAt"
        )
        VALUES ($1, TO_TIMESTAMP($2), 1, TO_TIMESTAMP($3))
        ON CONFLICT (key, "windowStart")
        DO UPDATE SET count = auth_rate_limits.count + 1
        RETURNING count
      `,
      [
        key,
        windowStartMs / 1000,
        resetAtMs / 1000,
      ],
    );

    const count = Number(rows[0]?.count || 0);
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((resetAtMs - now) / 1000),
      ),
    };
  } catch (error) {
    if (isRateLimitTableMissing(error)) {
      return consumeFixedWindow({
        key,
        limit,
        windowMs,
        now,
      });
    }

    throw error;
  }
}
