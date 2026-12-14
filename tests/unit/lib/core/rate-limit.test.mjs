import assert from "node:assert/strict";
import test from "node:test";

import {
  consumeFixedWindow,
  consumeDistributedFixedWindow,
  getRequestIp,
  resetRateLimits,
} from "../../../../lib/core/rate-limit.mjs";

test("fixed-window limit allows only the configured number", () => {
  resetRateLimits();
  const now = 1_700_000_000_000;

  assert.equal(
    consumeFixedWindow({
      key: "otp:test",
      limit: 2,
      windowMs: 10_000,
      now,
    }).allowed,
    true,
  );
  assert.equal(
    consumeFixedWindow({
      key: "otp:test",
      limit: 2,
      windowMs: 10_000,
      now,
    }).allowed,
    true,
  );
  assert.equal(
    consumeFixedWindow({
      key: "otp:test",
      limit: 2,
      windowMs: 10_000,
      now,
    }).allowed,
    false,
  );
  assert.equal(
    consumeFixedWindow({
      key: "otp:test",
      limit: 2,
      windowMs: 10_000,
      now: now + 10_000,
    }).allowed,
    true,
  );
});

test("request IP prefers forwarded and cloudflare headers", () => {
  const forwarded = new Request("https://example.test", {
    headers: { "x-forwarded-for": "203.0.113.1, 10.0.0.1" },
  });
  assert.equal(getRequestIp(forwarded), "203.0.113.1");

  const cf = new Request("https://example.test", {
    headers: { "cf-connecting-ip": "198.51.100.2" },
  });
  assert.equal(getRequestIp(cf), "198.51.100.2");
});

test("distributed fixed-window consumes an atomic database count", async () => {
  let count = 0;
  const db = {
    async query(sql) {
      if (sql.includes("DELETE FROM auth_rate_limits")) return { rows: [] };
      count += 1;
      return { rows: [{ count }] };
    },
  };
  const now = 1_700_000_000_000;

  assert.equal(
    (
      await consumeDistributedFixedWindow({
        db,
        key: "platform:test",
        limit: 2,
        windowMs: 10_000,
        now,
      })
    ).allowed,
    true,
  );
  assert.equal(
    (
      await consumeDistributedFixedWindow({
        db,
        key: "platform:test",
        limit: 2,
        windowMs: 10_000,
        now,
      })
    ).allowed,
    true,
  );
});

test("distributed fixed-window falls back to process-local storage", async () => {
  resetRateLimits();
  const db = {
    async query() {
      const error = new Error('relation "auth_rate_limits" does not exist');
      error.code = "42P01";
      throw error;
    },
  };
  const now = 1_700_000_000_000;

  const first = await consumeDistributedFixedWindow({
    db,
    key: "platform:fallback",
    limit: 1,
    windowMs: 10_000,
    now,
  });
  const second = await consumeDistributedFixedWindow({
    db,
    key: "platform:fallback",
    limit: 1,
    windowMs: 10_000,
    now,
  });

  assert.equal(first.allowed, true);
  assert.equal(second.allowed, false);
});

test("distributed fixed-window fails closed for database errors", async () => {
  const db = {
    async query() {
      throw new Error("database connection unavailable");
    },
  };

  await assert.rejects(
    consumeDistributedFixedWindow({
      db,
      key: "platform:database-down",
      limit: 1,
      windowMs: 10_000,
      now: 1_700_000_000_000,
    }),
    /database connection unavailable/,
  );
});
