#!/usr/bin/env node
/**
 * Verifies the audit-log query filters.
 *
 * Guards a specific footgun: the platform dispatcher reads its verb
 * from `?action=`, so an audit filter also named `action` silently
 * filters on the literal string "audit-log" and returns nothing.
 *
 *   node --env-file=.env scripts/verify/verify-audit-filter.mjs
 */

const BASE = process.env.VERIFY_BASE_URL || "http://localhost:3111";

const { PLATFORM_TOKEN_AUDIENCE, signToken } = await import("../../lib/auth/auth.js");
const { PLATFORM_SESSION_COOKIE } = await import("../../lib/platform/platform-session.mjs");

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) pass++;
  else fail++;

  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
}

const { rows } = await pool.query(
  `SELECT id, name, phone FROM users WHERE role = 'admin' AND "tenantId" IS NULL LIMIT 1`,
);

const admin = signToken({
  aud: PLATFORM_TOKEN_AUDIENCE,
  userId: rows[0].id,
  tenantId: null,
  role: "admin",
  name: rows[0].name,
  email: "",
  phone: rows[0].phone || "",
  permissions: [],
});

async function call(path, init) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Cookie: `${PLATFORM_SESSION_COOKIE}=${admin}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  return { status: res.status, body: await res.json().catch(() => null) };
}

async function main() {
  console.log(`\n--- Audit log filter verification against ${BASE} ---\n`);

  /* Seed one entry of each shape we filter on.
   * The reprice must be a real change: the route only logs fields that
   * actually moved, so submitting the current price logs nothing. */
  await call("/api/platform", {
    method: "PUT",
    body: JSON.stringify({
      action: "update-feature",
      featureKey: "inventory",
      yearlyPrice: 949,
    }),
  });

  await call("/api/platform", {
    method: "PUT",
    body: JSON.stringify({
      action: "set-feature-availability",
      featureKey: "invoices",
      status: "hidden",
    }),
  });

  const all = await call("/api/platform?action=audit-log&limit=20");

  check(
    "unfiltered log returns entries",
    all.body.total > 0 && all.body.entries.length > 0,
    `total=${all.body.total}`,
  );

  const actions = all.body.entries.map((e) => e.action);

  check("contains feature.update", actions.includes("feature.update"), actions.join(","));
  check(
    "contains feature.availability",
    actions.includes("feature.availability"),
    "",
  );

  const filtered = await call("/api/platform?action=audit-log&type=feature.update");

  check(
    "?type= filters to one action",
    filtered.body.total === 1 &&
      filtered.body.entries.every((e) => e.action === "feature.update"),
    `total=${filtered.body.total}`,
  );

  const paginated = await call("/api/platform?action=audit-log&limit=1&offset=1");

  check(
    "pagination returns a distinct window",
    paginated.body.limit === 1 && paginated.body.offset === 1,
    `limit=${paginated.body.limit} offset=${paginated.body.offset} entries=${paginated.body.entries.length}`,
  );

  const withActor = await call("/api/platform?action=audit-log&limit=1");

  check(
    "entries carry the acting admin",
    withActor.body.entries[0]?.actorId === rows[0].id,
    `actor=${withActor.body.entries[0]?.actorName}`,
  );

  /* Restore. */
  await call("/api/platform", {
    method: "PUT",
    body: JSON.stringify({
      action: "update-feature",
      featureKey: "inventory",
      yearlyPrice: 899,
    }),
  });

  await call("/api/platform", {
    method: "PUT",
    body: JSON.stringify({
      action: "set-feature-availability",
      featureKey: "invoices",
      status: "available",
    }),
  });

  await pool.query("DELETE FROM platform_audit_log");

  console.log(`\n${pass}/${pass + fail} checks passed.`);
}

main()
  .catch((error) => {
    console.error("HARNESS ERROR:", error);
    fail++;
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = fail > 0 ? 1 : 0;
  });
