import assert from "node:assert/strict";
import test from "node:test";

import {
  getPlatformSessionCookieOptions,
  getPlatformSessionToken,
  isPlatformSessionActive,
  isPlatformSessionTableMissing,
  PLATFORM_SESSION_COOKIE,
  PLATFORM_SESSION_MAX_AGE_SECONDS,
} from "../../../../lib/platform/platform-session.mjs";

test("platform session is read only from its dedicated cookie", () => {
  const request = new Request("https://example.test/api/platform", {
    headers: {
      cookie: `other=value; ${PLATFORM_SESSION_COOKIE}=signed.jwt.token`,
      authorization: "Bearer ignored.token",
    },
  });

  assert.equal(getPlatformSessionToken(request), "signed.jwt.token");
});

test("platform auth does not accept a bearer token in place of its cookie", () => {
  const request = new Request("https://example.test/api/platform", {
    headers: { authorization: "Bearer ignored.token" },
  });

  assert.equal(getPlatformSessionToken(request), null);
});

test("platform session cookie uses protected same-site attributes and token expiry", () => {
  const options = getPlatformSessionCookieOptions();

  assert.equal(options.httpOnly, true);
  assert.equal(options.secure, process.env.NODE_ENV === "production");
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.equal(options.maxAge, PLATFORM_SESSION_MAX_AGE_SECONDS);
});

test("platform session database check requires jti and matching active row", async () => {
  const db = {
    async query(sql, params) {
      assert.match(sql, /FROM platform_sessions/);
      assert.deepEqual(params, ["jti-1", "admin-1"]);
      return { rows: [{ jti: "jti-1" }] };
    },
  };

  assert.equal(
    await isPlatformSessionActive(db, {
      jti: "jti-1",
      userId: "admin-1",
    }),
    true,
  );
  assert.equal(
    await isPlatformSessionActive(db, { userId: "admin-1" }),
    false,
  );
});

test("missing platform session table fails session checks safely", async () => {
  const db = {
    async query() {
      const error = new Error('relation "platform_sessions" does not exist');
      error.code = "42P01";
      throw error;
    },
  };

  assert.equal(isPlatformSessionTableMissing({ code: "42P01" }), true);
  assert.equal(
    await isPlatformSessionActive(db, {
      jti: "jti-1",
      userId: "admin-1",
    }),
    false,
  );
});
