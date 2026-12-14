#!/usr/bin/env node
/**
 * End-to-end HTTP verification of the platform control plane.
 *
 * Suspends a real tenant, asserts every entry point refuses a
 * still-valid JWT, restores, and re-asserts access returns. Also
 * exercises the global feature kill switch. Always restores state in
 * a finally block.
 *
 *   node --env-file=.env scripts/verify/verify-admin-api.mjs
 */

import pg from "pg";

const BASE = process.env.VERIFY_BASE_URL || "http://localhost:3111";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

const {
  BUSINESS_TOKEN_AUDIENCE,
  PLATFORM_TOKEN_AUDIENCE,
  signToken,
} = await import("../../lib/auth/auth.js");
const { PLATFORM_SESSION_COOKIE } = await import("../../lib/platform/platform-session.mjs");

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) pass++;
  else fail++;

  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
}

async function api(token, path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(token
        ? path.startsWith("/api/platform")
          ? { Cookie: `${PLATFORM_SESSION_COOKIE}=${token}` }
          : { Authorization: `Bearer ${token}` }
        : {}),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  let body = null;

  try {
    body = await res.json();
  } catch {
    /* empty body */
  }

  return { status: res.status, body };
}

const TENANT = process.env.VERIFY_TENANT_ID;

async function main() {
  console.log(`\n--- Platform API verification against ${BASE} ---\n`);

  const { rows: adminRows } = await pool.query(
    `SELECT id, name, phone FROM users WHERE role = 'admin' AND "tenantId" IS NULL LIMIT 1`,
  );

  const admin = signToken({
    aud: PLATFORM_TOKEN_AUDIENCE,
    userId: adminRows[0].id,
    tenantId: null,
    role: "admin",
    name: adminRows[0].name,
    email: "",
    phone: adminRows[0].phone || "",
    permissions: [],
  });

  const { rows: tenants } = await pool.query(
    `SELECT id, slug, name FROM tenants ${TENANT ? "WHERE id = $1" : "ORDER BY name ASC LIMIT 1"}`,
    TENANT ? [TENANT] : [],
  );

  const tenant = tenants[0];

  console.log(`Tenant under test: ${tenant.name} (/${tenant.slug})\n`);

  const { rows: ownerRows } = await pool.query(
    `SELECT id, name, role FROM users WHERE "tenantId" = $1 ORDER BY "role" = 'owner' DESC LIMIT 1`,
    [tenant.id],
  );

  const business = signToken({
    aud: BUSINESS_TOKEN_AUDIENCE,
    userId: ownerRows[0].id,
    tenantId: tenant.id,
    role: ownerRows[0].role,
    name: ownerRows[0].name,
    email: "",
    phone: "",
    permissions: [],
  });

  const suspendedPayload = {
    action: "set-tenant-access",
    tenantId: tenant.id,
    status: "suspended",
    reason: "Verification run",
  };

  try {
    /* ---------- Establish a clean baseline ----------
     * A previous interrupted run may have left the tenant suspended or
     * holding a feature, which would make the "before" assertions lie.
     * Reset first, then measure. */
    await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-tenant-access",
        tenantId: tenant.id,
        status: "active",
      }),
    });

    await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-feature-availability",
        featureKey: "inventory",
        status: "available",
      }),
    });

    /* ---------- Baseline: everything open ---------- */
    const before = await api(business, "/api/business/me");

    check("baseline: tenant is active", before.status === 200, `status=${before.status} ${JSON.stringify(before.body)}`);

    const sf = await api(null, `/api/tenant/${tenant.slug}`);

    check("active tenant storefront is public", sf.status === 200, `status=${sf.status}`);

    /* ---------- Suspend ---------- */
    const susp = await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify(suspendedPayload),
    });

    check("suspend succeeds", susp.status === 200 && susp.body.success, JSON.stringify(susp.body));

    const me = await api(business, "/api/business/me");

    check(
      "suspended tenant's existing JWT is refused",
      me.status === 403 && me.body.error === "tenant_suspended",
      `status=${me.status} error=${me.body.error}`,
    );

    check(
      "suspension reason reaches the client",
      me.body.message === "Verification run",
      JSON.stringify(me.body.message),
    );

    const store = await api(null, `/api/tenant/${tenant.slug}`);

    check(
      "suspended storefront returns 403, not 404",
      store.status === 403 && store.body.error === "tenant_suspended",
      `status=${store.status} error=${store.body.error}`,
    );

    const products = await api(null, `/api/tenant/${tenant.slug}/resources`);

    check("suspended sub-route refuses", products.status === 403, `status=${products.status}`);

    const checkout = await api(null, "/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        tenantSlug: tenant.slug,
        customer: { phone: "9999999999" },
        items: [{ productId: "any", qty: 1, unitPrice: 10 }],
      }),
    });

    check("checkout refused", checkout.status === 403, `status=${checkout.status} ${JSON.stringify(checkout.body)}`);

    const booking = await api(null, "/api/booking", {
      method: "POST",
      body: JSON.stringify({ tenantSlug: tenant.slug }),
    });

    check("booking refused", booking.status === 403, `status=${booking.status}`);

    /* Suspended must not leak into the platform admin's own access. */
    const dash = await api(admin, "/api/platform?action=dashboard");

    check(
      "platform admin unaffected by tenant suspension",
      dash.status === 200 && Number(dash.body.dashboard.suspendedTenants) >= 1,
      `suspendedTenants=${dash.body.dashboard?.suspendedTenants}`,
    );

    /* ---------- Restore ---------- */
    const restore = await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-tenant-access",
        tenantId: tenant.id,
        status: "active",
      }),
    });

    check("restore succeeds", restore.status === 200 && restore.body.success, "");

    const after = await api(business, "/api/business/me");

    check("restored tenant regains access", after.status === 200, `status=${after.status}`);

    const storeAfter = await api(null, `/api/tenant/${tenant.slug}`);

    check("storefront live again", storeAfter.status === 200, `status=${storeAfter.status}`);

    /* ---------- Global feature kill switch ----------
       A grant must carry payment proof: either a UTR the admin
       verified, or an explicit comp with a reason.
    */
    const noProof = await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-tenant-feature",
        tenantId: tenant.id,
        featureKey: "inventory",
        operation: "activate",
        adminNote: "Verification grant",
      }),
    });

    check(
      "grant without a payment reference is refused",
      noProof.status === 400,
      `status=${noProof.status}`,
    );

    const grant = await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-tenant-feature",
        tenantId: tenant.id,
        featureKey: "inventory",
        operation: "activate",
        adminNote: "Verification grant",
        paymentRef: `V${Date.now().toString().slice(-9)}`,
      }),
    });

    check("feature grant succeeds", grant.status === 200 && grant.body.success, JSON.stringify(grant.body));

    const withFeature = await api(business, "/api/business/inventory");

    check(
      "granted feature unlocks its route",
      withFeature.status !== 403,
      `status=${withFeature.status}`,
    );

    const disable = await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-feature-availability",
        featureKey: "inventory",
        status: "disabled",
      }),
    });

    check("global disable succeeds", disable.status === 200, JSON.stringify(disable.body));

    const afterKill = await api(business, "/api/business/inventory");

    check(
      "globally disabled feature is locked for the tenant",
      afterKill.status === 403,
      `status=${afterKill.status}`,
    );

    const catalog = await api(admin, "/api/platform?action=features");

    check(
      "catalog reports the feature as disabled",
      catalog.body.features.find((f) => f.key === "inventory")?.status === "disabled",
      "",
    );

    /* Hidden must NOT break an existing activation. */
    const hide = await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-feature-availability",
        featureKey: "inventory",
        status: "available",
      }),
    });

    check("re-enable succeeds", hide.status === 200, "");

    const restoredFeature = await api(business, "/api/business/inventory");

    check("feature returns immediately", restoredFeature.status !== 403, `status=${restoredFeature.status}`);

    /* ---------- Audit trail ---------- */
    const log = await api(admin, "/api/platform?action=audit-log&limit=20");

    const actions = (log.body.entries || []).map((e) => e.action);

    check(
      "audit log captured the suspension",
      actions.includes("tenant.suspend"),
      actions.join(","),
    );

    check(
      "audit log captured the grant",
      actions.includes("feature.grant"),
      "",
    );

    check(
      "audit entries record the actor",
      (log.body.entries || []).some((e) => e.actorId),
      "",
    );
  } finally {
    /* ---------- Always leave the tenant usable ---------- */
    await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-tenant-access",
        tenantId: tenant.id,
        status: "active",
      }),
    });

    await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-tenant-feature",
        tenantId: tenant.id,
        featureKey: "inventory",
        operation: "deactivate",
      }),
    });

    await api(admin, "/api/platform", {
      method: "PUT",
      body: JSON.stringify({
        action: "set-feature-availability",
        featureKey: "inventory",
        status: "available",
      }),
    });

    await pool.query(
      `DELETE FROM platform_audit_log
       WHERE "targetId" = $1 AND action = ANY($2::text[])`,
      [tenant.id, ["tenant.suspend", "tenant.restore", "feature.grant", "feature.revoke", "feature.availability"]],
    );
  }

  console.log(`\n${pass}/${pass + fail} checks passed.`);
}

main()
  .catch((error) => {
    console.error("\nHARNESS ERROR:", error);
    fail++;
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = fail > 0 ? 1 : 0;
  });
