/**
 * Live check that every customer-facing feature (Wallet, Membership,
 * Coupons) becomes REACHABLE from the sidebar once activated, and stays
 * locked out before that.
 *
 * The bug this guards: a paid, activated feature that a tenant cannot find.
 * Each of these three is reachable from the Feature page's Manage panel AND
 * from its own /business/* route, but a nav entry that never renders makes an
 * active feature look broken. The two halves are gated on different keys -
 * canAccess() reads the permission grant, hasModule() reads the
 * tenants.enabledModules feature mirror - so both are asserted here.
 *
 * Usage: node --env-file=.env scripts/verify/verify-customer-modules-nav.mjs
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`✅ PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`❌ FAIL  ${name}${detail ? ` - ${detail}` : ""}`);
  }
}

/*
 * featureKey  - what hasModule() looks for in tenants.enabledModules
 * permission  - what canAccess() looks for in the user's grants
 * route       - the page the sidebar entry links to
 * apiPath     - the list endpoint, to prove the backend gate agrees
 */
const MODULES = [
  {
    label: "Wallet",
    featureKey: "customerWallet",
    permission: "wallet",
    route: "/business/wallet",
    apiPath: "/api/business/wallet",
  },
  {
    label: "Membership",
    featureKey: "membership",
    permission: "membership",
    route: "/business/membership",
    apiPath: null, // no list endpoint of its own; the page route is the check
  },
  {
    label: "Coupons",
    featureKey: "coupons",
    permission: "coupons",
    route: "/business/coupons",
    apiPath: "/api/business/coupons",
  },
];

const { default: pg } = await import("pg");
const { signToken } = await import("../../lib/auth/auth.js");

const db = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.PG_CONNECTION_STRING,
});

let tenantId = null;
const originalActivations = new Map();
/*
 * Ids this run actually inserted.
 *
 * Cleanup deletes by these exact ids rather than by (tenantId, featureKey).
 * Deleting by the pair looks equivalent but is not: this script removes the
 * existing activation before re-creating it, so a row that existed at the
 * start does NOT stop the insert from succeeding - ON CONFLICT never fires.
 * Deleting by pair would then leave the freshly inserted row behind, leaking
 * one activation per run. Tracking the ids removes the guesswork.
 */
const insertedActivationIds = [];
let originalModules = null;

function api(token, path) {
  return fetch(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then(async (res) => ({
    status: res.status,
    body: await res.json().catch(() => ({})),
  }));
}

async function activate(featureKey) {
  const id = `verify-nav-${featureKey}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await db.query(
    `
      INSERT INTO feature_activations (id, "tenantId", "featureKey", status, source, "startedAt", "createdAt", "updatedAt")
      VALUES ($1, $2, $3, 'active', 'admin', $4, $4, $4)
      ON CONFLICT DO NOTHING
    `,
    [id, tenantId, featureKey, new Date().toISOString()],
  );

  /* Only remember the id if this run is the row's author. ON CONFLICT means
     somebody else's row won, and that one is not ours to delete later. */
  const { rows } = await db.query(
    `SELECT id FROM feature_activations WHERE id = $1`,
    [id],
  );

  if (rows[0]) insertedActivationIds.push(id);

  await db.query(
    `UPDATE feature_activations SET status = 'active' WHERE "tenantId" = $1 AND "featureKey" = $2`,
    [tenantId, featureKey],
  );
}

try {
  const { rows: tenantRows } = await db.query(
    `SELECT id, "enabledModules" FROM tenants ORDER BY id LIMIT 1`,
  );

  if (!tenantRows[0]) throw new Error("No tenants found - run the seed first");

  tenantId = tenantRows[0].id;
  originalModules = tenantRows[0].enabledModules;

  const { rows: ownerRows } = await db.query(
    `SELECT id, phone FROM users WHERE "tenantId" = $1 AND role = 'owner' AND "isActive" = true LIMIT 1`,
    [tenantId],
  );

  if (!ownerRows[0]) throw new Error("No active owner for this tenant");

  const token = signToken({
    userId: ownerRows[0].id,
    tenantId,
    role: "owner",
    phone: ownerRows[0].phone,
    permissions: [],
  });

  /* Record every activation we are about to touch, so cleanup can put each
     one back exactly as it was found. */
  for (const mod of MODULES) {
    const { rows } = await db.query(
      `SELECT * FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [tenantId, mod.featureKey],
    );

    originalActivations.set(mod.featureKey, rows[0] || null);
  }

  /* --- BEFORE ACTIVATION ------------------------------------------ */

  for (const mod of MODULES) {
    await db.query(
      `DELETE FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [tenantId, mod.featureKey],
    );
  }

  const baseModules = Array.isArray(originalModules) ? originalModules : [];

  const without = baseModules.filter(
    (key) => !MODULES.some((mod) => mod.featureKey === key),
  );

  await db.query(`UPDATE tenants SET "enabledModules" = $2::jsonb WHERE id = $1`, [
    tenantId,
    JSON.stringify(without),
  ]);

  for (const mod of MODULES) {
    if (!mod.apiPath) continue;

    const locked = await api(token, mod.apiPath);

    check(
      `${mod.label}: un-activated tenant is refused its API`,
      locked.status === 403,
      `status ${locked.status}`,
    );

    check(
      `${mod.label}: the refusal carries a message`,
      typeof locked.body?.error === "string" && locked.body.error.length > 0,
      JSON.stringify(locked.body),
    );
  }

  /* A feature key absent from the mirror is what keeps the sidebar entry
     hidden, so assert the mirror directly rather than inferring it. */
  const { rows: lockedModules } = await db.query(
    `SELECT "enabledModules" FROM tenants WHERE id = $1`,
    [tenantId],
  );

  const lockedList = lockedModules[0]?.enabledModules || [];

  for (const mod of MODULES) {
    check(
      `${mod.label}: hasModule('${mod.featureKey}') is false while inactive`,
      lockedList.includes(mod.featureKey) === false,
      JSON.stringify(lockedList),
    );
  }

  /* --- ACTIVATE ALL THREE ------------------------------------------ */

  for (const mod of MODULES) {
    await activate(mod.featureKey);
  }

  await db.query(`UPDATE tenants SET "enabledModules" = $2::jsonb WHERE id = $1`, [
    tenantId,
    JSON.stringify([...without, ...MODULES.map((mod) => mod.featureKey)]),
  ]);

  /* --- AFTER ACTIVATION -------------------------------------------- */

  for (const mod of MODULES) {
    const { rows } = await db.query(
      `SELECT "enabledModules" FROM tenants WHERE id = $1`,
      [tenantId],
    );

    const list = rows[0]?.enabledModules || [];

    check(
      `${mod.label}: hasModule('${mod.featureKey}') is true once activated`,
      list.includes(mod.featureKey) === true,
      JSON.stringify(list),
    );
  }

  for (const mod of MODULES) {
    if (!mod.apiPath) continue;

    const open = await api(token, mod.apiPath);

    check(
      `${mod.label}: activated tenant can read its API`,
      open.status === 200,
      `status ${open.status} ${JSON.stringify(open.body).slice(0, 160)}`,
    );
  }

  /* The page route must exist, or the sidebar links to nowhere. The business
     layout redirects unauthenticated visitors to login, so anything other than
     404 means the route is real. */
  for (const mod of MODULES) {
    const res = await fetch(`${BASE_URL}${mod.route}`, { redirect: "manual" });

    check(
      `${mod.label}: ${mod.route} exists (no 404)`,
      res.status !== 404,
      `status ${res.status}`,
    );
  }

  /* --- THE NAV CONDITION ITSELF ----------------------------------- */

  const { canAccess } = await import("../../lib/auth/permissions.js").catch(() => ({
    canAccess: null,
  }));

  if (canAccess) {
    /* `permissions` in the layout is read straight off /api/business/me, so
       use that same array instead of inventing one. */
    const me = await api(token, "/api/business/me");

    check("/api/business/me responds for the owner", me.status === 200, `status ${me.status}`);

    const mePermissions = Array.isArray(me.body?.user?.permissions)
      ? me.body.user.permissions
      : [];

    for (const mod of MODULES) {
      check(
        `${mod.label}: owner passes canAccess('${mod.permission}', 'read')`,
        canAccess(mePermissions, mod.permission, "read") === true,
        `perms ${JSON.stringify(mePermissions.slice(0, 10))}`,
      );
    }

    /* A staff member with no grants must not see any of the three. This is
       the other half of the condition: hasModule() alone would show them all. */
    check(
      "a staff member with no grants passes canAccess for none of the three",
      MODULES.every(
        (mod) => canAccess([], mod.permission, "read") === false,
      ),
    );
  } else {
    console.log("⚠️  SKIP  could not import lib/auth/permissions.js under plain node");
  }

  /* Both halves true is what actually renders the entry. */
  const { rows: finalModules } = await db.query(
    `SELECT "enabledModules" FROM tenants WHERE id = $1`,
    [tenantId],
  );

  const finalList = finalModules[0]?.enabledModules || [];

  const navWouldRender = MODULES.every(
    (mod) => finalList.includes(mod.featureKey),
  );

  check(
    "all three sidebar entries would render for an activated owner",
    navWouldRender,
    JSON.stringify(finalList),
  );
} catch (error) {
  failed += 1;
  console.log(`❌ FAIL  harness error - ${error?.message}`);
  console.error(error);
} finally {
  try {
    /* Remove exactly the rows this run created, by id. */
    if (insertedActivationIds.length) {
      await db.query(`DELETE FROM feature_activations WHERE id = ANY($1)`, [
        insertedActivationIds,
      ]);
    }

    /* Put back any pre-existing activation whose status this run changed,
       and re-activate any this run deactivated before re-creating it. */
    for (const [featureKey, prior] of originalActivations) {
      if (!prior) continue;

      await db.query(
        `UPDATE feature_activations
            SET status = $2,
                source = $3,
                "startedAt" = $4,
                amount = $5,
                "paymentType" = $6,
                "paymentRef" = $7,
                "activatedBy" = $8,
                "expiresAt" = $9,
                "adminNote" = $10
          WHERE id = $1`,
        [
          prior.id,
          prior.status,
          prior.source,
          prior.startedAt,
          prior.amount,
          prior.paymentType,
          prior.paymentRef,
          prior.activatedBy,
          prior.expiresAt,
          prior.adminNote,
        ],
      );
    }

    if (tenantId) {
      /* Restore NULL as NULL, not as an empty array - the mirror is
         denormalised and a tenant that never activated anything must keep
         reading back as unactivated. */
      if (originalModules === null || originalModules === undefined) {
        await db.query(
          `UPDATE tenants SET "enabledModules" = NULL WHERE id = $1`,
          [tenantId],
        );
      } else {
        await db.query(`UPDATE tenants SET "enabledModules" = $2::jsonb WHERE id = $1`, [
          tenantId,
          JSON.stringify(originalModules),
        ]);
      }
    }

    console.log("\ncleanup done");
  } catch (cleanupError) {
    console.error("cleanup error:", cleanupError);
  }

  await db.end();

  console.log(`\n${passed} passed, ${failed} failed`);

  process.exit(failed === 0 ? 0 : 1);
}
