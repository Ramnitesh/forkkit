import { consumeDistributedFixedWindow, getRequestIp } from "./rate-limit.mjs";

const MINUTE = 60 * 1000;

/*
 * Limits for unauthenticated actions. IP limits are generous because many
 * mobile customers share one carrier IP. `subjectLimit` counts per phone.
 */
export const PUBLIC_LIMITS = {
  /* Each request can send a paid SMS. */
  "otp-request": { windowMs: 10 * MINUTE, ipLimit: 50, subjectLimit: 5 },
  "otp-verify": { windowMs: 10 * MINUTE, ipLimit: 100, subjectLimit: 10 },
  signup: { windowMs: 60 * MINUTE, ipLimit: 20 },
  checkout: { windowMs: 10 * MINUTE, ipLimit: 60 },
  booking: { windowMs: 10 * MINUTE, ipLimit: 60 },
  /* Crash reports from browsers; each can add a row. */
  "client-error": { windowMs: 10 * MINUTE, ipLimit: 30 },
};

/**
 * `subject` is the phone number; `scope` (the store slug) gives each store its
 * own IP counter.
 */
export async function checkPublicLimit({ db, request, action, subject, scope, now }) {
  const policy = PUBLIC_LIMITS[action];
  if (!policy) throw new Error(`Unknown rate limit action: ${action}`);

  const ip = getRequestIp(request);
  const checks = [];

  /* IP first, so a blocked IP does not use up someone else's phone allowance.
     Skipped when the IP is unknown: everyone would share one counter. */
  if (ip !== "unknown") {
    const suffix = scope ? `:${String(scope).slice(0, 64)}` : "";
    checks.push({ key: `${action}-ip:${ip}${suffix}`, limit: policy.ipLimit });
  }
  if (policy.subjectLimit && subject) {
    checks.push({ key: `${action}:${subject}`, limit: policy.subjectLimit });
  }

  for (const { key, limit } of checks) {
    const result = await consumeDistributedFixedWindow({
      db,
      key,
      limit,
      windowMs: policy.windowMs,
      now,
    });
    if (!result.allowed) return result;
  }

  return { allowed: true };
}
