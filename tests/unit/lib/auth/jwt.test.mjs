import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";

import { getJwtSecret } from "../../../../lib/auth/jwt-secret.mjs";
import { signToken, verifyToken } from "../../../../lib/auth/jwt.mjs";

function withEnvironment(values, callback) {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );

  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    return callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function signRawToken(header, payload, secret = "jwt-test-secret") {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const data = `${encode(header)}.${encode(payload)}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64url");

  return `${data}.${signature}`;
}

test("production JWT configuration requires JWT_SECRET", () => {
  withEnvironment(
    { JWT_SECRET: undefined, NODE_ENV: "production" },
    () => {
      assert.throws(() => getJwtSecret(), /JWT_SECRET is required in production/);
      assert.throws(() => signToken({ sub: "user-1" }), /JWT_SECRET is required/);
      assert.throws(() => verifyToken("invalid"), /JWT_SECRET is required/);
    }
  );
});

test("development retains the local secret fallback", () => {
  withEnvironment(
    { JWT_SECRET: undefined, NODE_ENV: "development" },
    () => {
      assert.equal(getJwtSecret(), "dev-secret");
      const token = signToken({ sub: "user-1" });
      assert.equal(verifyToken(token).sub, "user-1");
    }
  );
});

test("production accepts a configured JWT_SECRET", () => {
  withEnvironment(
    { JWT_SECRET: "test-secret-with-sufficient-length", NODE_ENV: "production" },
    () => {
      assert.equal(getJwtSecret(), "test-secret-with-sufficient-length");
      const token = signToken({ sub: "user-1" });
      assert.equal(verifyToken(token).sub, "user-1");
    }
  );
});

test("JWT verification rejects unsupported headers and malformed claims", () => {
  withEnvironment(
    { JWT_SECRET: "jwt-test-secret", NODE_ENV: "test" },
    () => {
      const now = Math.floor(Date.now() / 1000);
      const header = { alg: "HS256", typ: "JWT" };
      const payload = { sub: "user-1", iat: now, exp: now + 60 };

      assert.equal(
        verifyToken(signRawToken({ alg: "none", typ: "JWT" }, payload)),
        null,
      );
      assert.equal(
        verifyToken(
          signRawToken(header, { sub: "user-1", exp: now + 60 }),
        ),
        null,
      );
      assert.equal(
        verifyToken(signRawToken(header, { ...payload, exp: now })),
        null,
      );
    }
  );
});

test("JWT verification rejects extra segments and modified signatures", () => {
  withEnvironment(
    { JWT_SECRET: "jwt-test-secret", NODE_ENV: "test" },
    () => {
      const token = signToken({ sub: "user-1" });
      const [header, payload] = token.split(".");

      assert.equal(verifyToken(`${token}.extra`), null);
      assert.equal(verifyToken(`${header}.${payload}.${"A".repeat(43)}`), null);
    }
  );
});

test("JWT signer rejects non-positive or non-finite expiry durations", () => {
  withEnvironment(
    { JWT_SECRET: "jwt-test-secret", NODE_ENV: "test" },
    () => {
      assert.throws(() => signToken({}, 0), /Token expiry/);
      assert.throws(() => signToken({}, -1), /Token expiry/);
      assert.throws(() => signToken({}, Number.NaN), /Token expiry/);
    },
  );
});
