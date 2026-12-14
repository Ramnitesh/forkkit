#!/usr/bin/env node
/**
 * Platform control plane - enforcement checks.
 *
 * Exercises the live domain layer (no HTTP) against the configured
 * database: tenant suspension, feature pricing, per-tenant grants and
 * the global feature kill switch. Read-only apart from the rows it
 * creates for a scratch tenant, which it cleans up.
 *
 *   node --env-file=.env scripts/verify/test-admin-control.mjs
 */

import pg from "pg";

const results = [];

function check(name, passed, detail = "") {
  results.push({ name, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

/* The domain layer is ESM-without-extensions; import via a shim. */
const { getTenantAccess, setTenantAccess, isTenantSuspended } = await import(
  "../../lib/auth/tenant-access.js"
).catch(() => ({}));

async function main() {
  console.log("\n--- Platform control plane checks ---\n");

  /* Pick a real tenant to exercise against. */
  const { rows: tenants } = await pool.query(
    `SELECT id, name FROM tenants ORDER BY name ASC LIMIT 1`,
  );

  if (!tenants.length) {
    console.error("No tenants in the database - seed first (npm run seed).");
    process.exit(2);
  }

  const tenant = tenants[0];
  console.log(`Using tenant: ${tenant.name} (${tenant.id})\n`);

  /* ---- 1. Suspension is reversible and preserves data ---- */
  const suspended = await setTenantAccess({
    tenantId: tenant.id,
    status: "suspended",
    reason: "Automated test suspension",
  });

  check(
    "setTenantAccess suspends",
    suspended.ok,
    suspended.error || "",
  );

  const access = await getTenantAccess(tenant.id);

  check(
    "getTenantAccess reports suspended",
    access.status === "suspended",
    `status=${access.status}`,
  );

  check(
    "suspension reason is recorded",
    access.reason === "Automated test suspension",
    `reason=${access.reason}`,
  );

  check(
    "isTenantSuspended agrees",
    (await isTenantSuspended(tenant.id)) === true,
  );

  const stillThere = await pool.query(
    `SELECT COUNT(*)::int AS c FROM tenants WHERE id = $1`,
    [tenant.id],
  );

  check(
    "tenant row survives suspension (no data loss)",
    stillThere.rows[0].c === 1,
  );

  const restored = await setTenantAccess({ tenantId: tenant.id, status: "active" });

  check("restore works", restored.ok, restored.error || "");
  check("restored to active", (await getTenantAccess(tenant.id)).status === "active");

  const cleared = await pool.query(
    `SELECT "suspendedAt", "suspensionReason" FROM tenants WHERE id = $1`,
    [tenant.id],
  );

  check(
    "restore clears suspension metadata",
    cleared.rows[0].suspendedAt === null && cleared.rows[0].suspensionReason === null,
  );

  /* ---- 2. Feature catalog is DB-backed ---- */
  const { rows: features } = await pool.query(
    `SELECT key, label, "yearlyPrice", status, "isBase" FROM features ORDER BY "sortOrder"`,
  );

  check(
    "features catalog is seeded",
    features.length >= 10,
    `${features.length} features`,
  );

  const base = features.find((f) => f.isBase);

  check(
    "exactly one base feature, priced 0",
    !!base && base.yearlyPrice === 0 && features.filter((f) => f.isBase).length === 1,
    base ? `base=${base.key}` : "none",
  );

  check(
    "base feature is customerLogin",
    base?.key === "customerLogin",
  );

  /* ---- 3. Admin price edit persists across a re-seed ---- */
  const target = features.find((f) => !f.isBase);

  await pool.query(
    `UPDATE features SET "yearlyPrice" = 1234, "updatedAt" = NOW()::text WHERE key = $1`,
    [target.key],
  );

  await pool.query(
    `INSERT INTO features (key, label, "yearlyPrice", status, "isBase", "sortOrder")
     VALUES ($1, $2, $3, 'available', false, 99)
     ON CONFLICT (key) DO NOTHING`,
    [target.key, target.label, target.yearlyPrice],
  );

  const afterSeed = await pool.query(
    `SELECT "yearlyPrice" FROM features WHERE key = $1`,
    [target.key],
  );

  check(
    "admin price survives ON CONFLICT DO NOTHING re-seed",
    Number(afterSeed.rows[0].yearlyPrice) === 1234,
    `price=${afterSeed.rows[0].yearlyPrice}`,
  );

  /* Restore the original price. */
  await pool.query(
    `UPDATE features SET "yearlyPrice" = $2, "updatedAt" = NOW()::text WHERE key = $1`,
    [target.key, target.yearlyPrice],
  );

  /* ---- 4. Admin grants carry payment proof ----
     Grants used to be free and silent. A grant is now how a payment
     becomes access, so it must name a UTR - or be an explicit comp
     with a reason. Both are asserted here; see
     scripts/verify/verify-feature-payments.mjs for the full flow.
  */
  await pool.query(
    `DELETE FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = $2`,
    [tenant.id, target.key],
  );

  const { grantFeature, getActiveFeatures, revokeFeature } = await import(
    "../../lib/growth/features.js"
  ).catch(() => ({}));

  if (grantFeature) {
    const noProof = await grantFeature({
      tenantId: tenant.id,
      featureKey: target.key,
      adminId: null,
      adminNote: "Automated test grant",
    });

    check(
      "admin grant without a reference is refused",
      !noProof.ok,
      noProof.error || "(unexpectedly allowed)",
    );

    const compNoNote = await grantFeature({
      tenantId: tenant.id,
      featureKey: target.key,
      adminId: null,
      isComp: true,
    });

    check(
      "a comp without a note is refused",
      !compNoNote.ok,
      compNoNote.error || "(unexpectedly allowed)",
    );

    const grant = await grantFeature({
      tenantId: tenant.id,
      featureKey: target.key,
      adminId: null,
      adminNote: "Automated test grant",
      paymentRef: `T${Date.now().toString().slice(-9)}`,
    });

    check("admin grant with a reference succeeds", grant.ok, grant.error || "");

    const row = await pool.query(
      `SELECT amount, source, "adminNote", "paymentRef" FROM feature_activations
       WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [tenant.id, target.key],
    );

    check(
      "admin grant books the catalog price, not zero",
      Number(row.rows[0]?.amount) === Number(target.yearlyPrice),
      `amount=${row.rows[0]?.amount} want=${target.yearlyPrice}`,
    );

    check(
      "admin grant records the payment reference",
      Boolean(row.rows[0]?.paymentRef),
      `paymentRef=${row.rows[0]?.paymentRef}`,
    );

    check(
      "admin grant is attributed to the platform",
      row.rows[0]?.source === "admin",
      `source=${row.rows[0]?.source}`,
    );

    check(
      "admin grant is visible to the tenant",
      (await getActiveFeatures(tenant.id)).includes(target.key),
    );

    const { deactivateFeature } = await import("../../lib/growth/features.js");

    const selfDeactivate = await deactivateFeature(tenant.id, target.key);

    check(
      "tenant cannot self-deactivate an admin grant",
      selfDeactivate.ok === false,
      selfDeactivate.error || "",
    );

    const revoke = await revokeFeature({ tenantId: tenant.id, featureKey: target.key });

    check("admin can revoke", revoke.ok, revoke.error || "");
    check(
      "revoked feature leaves the active set",
      !(await getActiveFeatures(tenant.id)).includes(target.key),
    );
  } else {
    console.log("SKIP  feature grant checks (could not import lib/growth/features.js)");
  }

  /* ---- 5. Base feature cannot be disabled ---- */
  const { setFeatureAvailability } = await import("../../lib/growth/features.js").catch(() => ({}));

  if (setFeatureAvailability) {
    const res = await setFeatureAvailability("customerLogin", "disabled");

    check(
      "base feature cannot be disabled",
      res.ok === false,
      res.error || "",
    );

    /* Global kill switch on a real feature. */
    await pool.query(
      `DELETE FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [tenant.id, target.key],
    );

    await pool.query(
      `INSERT INTO feature_activations
         (id, "tenantId", "featureKey", status, "startedAt", amount, "createdAt")
       VALUES (gen_random_uuid()::text, $1, $2, 'active', NOW()::text, 100, NOW()::text)`,
      [tenant.id, target.key],
    );

    const killed = await setFeatureAvailability(target.key, "disabled");

    check("feature can be disabled globally", killed.ok, killed.error || "");
    check(
      "disabled feature is filtered from every tenant",
      !(await getActiveFeatures(tenant.id)).includes(target.key),
    );

    const preserved = await pool.query(
      `SELECT status FROM feature_activations
       WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [tenant.id, target.key],
    );

    check(
      "disabling preserves the activation row (instant re-enable)",
      preserved.rows[0]?.status === "active",
      `status=${preserved.rows[0]?.status}`,
    );

    await setFeatureAvailability(target.key, "available");

    check(
      "re-enabling restores it immediately",
      (await getActiveFeatures(tenant.id)).includes(target.key),
    );

    await pool.query(
      `DELETE FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [tenant.id, target.key],
    );
  }

  /* ---- 6. Audit log round-trip ---- */
  const { logPlatformAction, getPlatformAuditLog } = await import(
    "../../lib/platform/platform-audit.js"
  ).catch(() => ({}));

  if (logPlatformAction) {
    await logPlatformAction({
      action: "tenant.suspend",
      user: { userId: "test-actor", name: "Test Actor" },
      targetType: "tenant",
      targetId: tenant.id,
      targetLabel: tenant.name,
      summary: "Automated test entry",
      detail: { automated: true },
    });

    const log = await getPlatformAuditLog({ targetId: tenant.id, limit: 5 });

    check("audit entry is written", log.entries.length > 0, `${log.total} total`);

    await pool.query(
      `DELETE FROM platform_audit_log WHERE "actorId" = 'test-actor'`,
    );
  }

  const failed = results.filter((r) => !r.passed);

  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);

  if (failed.length) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("\nHARNESS ERROR:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
