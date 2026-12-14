import assert from "node:assert/strict";
import test from "node:test";

import { checkPublicLimit, PUBLIC_LIMITS } from "../../../../lib/core/public-rate-limit.mjs";

function fakeDb() {
  const counts = new Map();
  return {
    counts,
    async query(sql, params) {
      if (sql.includes("DELETE FROM auth_rate_limits")) return { rows: [] };
      const [key, windowStart] = params;
      const id = `${key}@${windowStart}`;
      counts.set(id, (counts.get(id) || 0) + 1);
      return { rows: [{ count: counts.get(id) }] };
    },
  };
}

const now = 1_700_000_000_000;
const from = (ip) =>
  new Request("https://example.test", {
    headers: ip ? { "x-forwarded-for": ip } : {},
  });

test("one phone number is limited, then allowed in the next window", async () => {
  const db = fakeDb();
  const { subjectLimit, windowMs } = PUBLIC_LIMITS["otp-request"];
  const send = (at) =>
    checkPublicLimit({ db, request: from("203.0.113.1"), action: "otp-request", subject: "+919800000001", now: at });

  for (let i = 0; i < subjectLimit; i += 1) {
    assert.equal((await send(now)).allowed, true);
  }
  const blocked = await send(now);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  assert.equal((await send(now + windowMs)).allowed, true);
});

test("one IP cannot spread requests across many numbers", async () => {
  const db = fakeDb();
  const send = (subject) =>
    checkPublicLimit({ db, request: from("203.0.113.2"), action: "otp-request", subject, now });

  for (let i = 0; i < PUBLIC_LIMITS["otp-request"].ipLimit; i += 1) {
    assert.equal((await send(`+9198${i}`)).allowed, true);
  }
  assert.equal((await send("+910000")).allowed, false);
  /* The blocked request did not count against that number. */
  assert.ok(![...db.counts.keys()].some((key) => key.includes("+910000")));
});

test("each store has its own checkout counter", async () => {
  const db = fakeDb();
  const order = (scope) =>
    checkPublicLimit({ db, request: from("203.0.113.3"), action: "checkout", scope, now });

  for (let i = 0; i < PUBLIC_LIMITS.checkout.ipLimit; i += 1) await order("cafe");
  assert.equal((await order("cafe")).allowed, false);
  assert.equal((await order("salon")).allowed, true);
});

test("requests with no IP header do not share an IP counter", async () => {
  const db = fakeDb();
  for (let i = 0; i <= PUBLIC_LIMITS.checkout.ipLimit; i += 1) {
    assert.equal((await checkPublicLimit({ db, request: from(), action: "checkout", now })).allowed, true);
  }
});

test("an unknown action is an error, not an unlimited request", async () => {
  await assert.rejects(checkPublicLimit({ db: fakeDb(), request: from(), action: "nope", now }));
});
