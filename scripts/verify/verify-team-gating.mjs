#!/usr/bin/env node
/**
 * Feature-gating harness for the Team & Staff area.
 *
 * The bug this guards: "Team & Staff" was the only sidebar item with
 * no `hasModule(...)` check, and none of the 12 team/staff API handlers
 * called `requireModule` at all. A tenant that had switched the feature
 * off still saw the menu and every route still answered 200.
 *
 * The rule now: the whole area - nav item, all 12 private handlers and
 * the public staff roster - is gated on the single `teams` feature.
 * Role checks are unchanged; this only adds the entitlement gate.
 *
 * Self-restoring. It reads existing tenants (one holder, one non-holder)
 * and never grants or revokes anything, so there is no entitlement to
 * put back. The one thing it does change is `features.status` for the
 * kill-switch case, restored in `finally`.
 *
 * Usage:
 *   node --env-file=.env scripts/verify/verify-team-gating.mjs
 *   (needs the app running: npx next start -p 3111)
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const BASE = process.env.VERIFY_BASE_URL || "http://localhost:3111";

const { default: pg } = await import("pg");

const { signToken } = await import("../../lib/auth/auth.js");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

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
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

function tokenFor(row) {
  return signToken({
    userId: row.id,
    tenantId: row.tenantId,
    role: row.role,
    name: row.name,
    email: row.email || "",
    phone: row.phone || "",
    permissions: Array.isArray(row.permissions) ? row.permissions : [],
  });
}

/**
 * Every private handler in the Team & Staff area, with the verb it
 * expects. A 403 is returned by the gate before the handler body runs,
 * so the payload can be minimal and nothing is ever written.
 */
const PRIVATE_ROUTES = [
  { label: "GET  /business/team", path: "/api/business/team", method: "GET" },
  {
    label: "POST /business/team",
    path: "/api/business/team",
    method: "POST",
    body: { name: "Harness", phone: "9999999999" },
  },
  {
    label: "PATCH /business/team/:id",
    path: "/api/business/team/00000000-0000-0000-0000-000000000000",
    method: "PATCH",
    body: { name: "Harness" },
  },
  {
    label: "DELETE /business/team/:id",
    path: "/api/business/team/00000000-0000-0000-0000-000000000000",
    method: "DELETE",
  },
  {
    label: "GET  /business/team/attendance/me",
    path: "/api/business/team/attendance/me",
    method: "GET",
  },
  {
    label: "POST /business/team/attendance/me",
    path: "/api/business/team/attendance/me",
    method: "POST",
    body: { action: "checkIn" },
  },
  { label: "GET  /business/staff", path: "/api/business/staff", method: "GET" },
  {
    label: "GET  /business/staff/attendance",
    path: "/api/business/staff/attendance?from=2026-01-01&to=2026-01-31",
    method: "GET",
  },
  {
    label: "POST /business/staff/attendance",
    path: "/api/business/staff/attendance",
    method: "POST",
    body: { userId: "00000000-0000-0000-0000-000000000000" },
  },
  {
    label: "GET  /business/staff/availability",
    path: "/api/business/staff/availability?staffId=00000000-0000-0000-0000-000000000000&from=2026-01-01&to=2026-01-02",
    method: "GET",
  },
  {
    label: "POST /business/staff/shifts",
    path: "/api/business/staff/shifts",
    method: "POST",
    body: {
      userId: "00000000-0000-0000-0000-000000000000",
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "17:00",
    },
  },
  {
    label: "DELETE /business/staff/shifts",
    path: "/api/business/staff/shifts?id=00000000-0000-0000-0000-000000000000",
    method: "DELETE",
  },
];

async function main() {
  console.log(`\n--- Team & Staff gating verification against ${BASE} ---\n`);

  /* ---------------- pick a holder and a non-holder ---------------- */

  const { rows: holderTenants } = await pool.query(
    `SELECT t.id, t.name, t.slug
       FROM tenants t
       JOIN feature_activations fa
         ON fa."tenantId" = t.id
        AND fa."featureKey" = 'teams'
        AND fa.status = 'active'
      ORDER BY t.name ASC
      LIMIT 1`,
  );

  const { rows: nonHolderTenants } = await pool.query(
    `SELECT t.id, t.name, t.slug
       FROM tenants t
       JOIN users u
         ON u."tenantId" = t.id AND u.role = 'owner'
      WHERE NOT EXISTS (
        SELECT 1
          FROM feature_activations fa
         WHERE fa."tenantId" = t.id
           AND fa."featureKey" = 'teams'
           AND fa.status = 'active'
      )
      ORDER BY t.name ASC
      LIMIT 1`,
  );

  if (!holderTenants.length || !nonHolderTenants.length) {
    console.log(
      "SKIP  needs at least one tenant holding `teams` and one owner-only tenant without it",
    );
    process.exit(1);
  }

  const holder = holderTenants[0];
  const nonHolder = nonHolderTenants[0];

  console.log(`holder    : ${holder.name} (/${holder.slug})`);
  console.log(`non-holder: ${nonHolder.name} (/${nonHolder.slug})\n`);

  const usersFor = async (tenantId, role) => {
    const { rows } = await pool.query(
      `SELECT id, "tenantId", name, email, phone, role, permissions
         FROM users
        WHERE "tenantId" = $1 AND role = $2 AND "isActive" = true
        ORDER BY name ASC
        LIMIT 1`,
      [tenantId, role],
    );

    return rows[0] || null;
  };

  const holderOwner = await usersFor(holder.id, "owner");
  const nonHolderOwner = await usersFor(nonHolder.id, "owner");

  if (!holderOwner || !nonHolderOwner) {
    console.log("SKIP  could not find an active owner on both tenants");
    process.exit(1);
  }

  const holderOwnerToken = tokenFor(holderOwner);
  const nonHolderOwnerToken = tokenFor(nonHolderOwner);

  /* snapshot the one row the kill-switch case mutates */
  const { rows: featureBefore } = await pool.query(
    `SELECT status FROM features WHERE key = 'teams'`,
  );

  const originalStatus = featureBefore[0]?.status ?? "available";

  /* The temp staff user used for the role-narrowing checks. */
  const staffId = `00000000-0000-4000-8000-0000000gate1`;

  const dropTempStaff = async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [staffId]).catch(() => {});
  };

  try {
    /* =========================================================
       1. Non-holder: every route in the area must 403.
       ========================================================= */

    console.log("--- non-holder must be refused everywhere ---");

    for (const r of PRIVATE_ROUTES) {
      const { status } = await api(nonHolderOwnerToken, r.path, {
        method: r.method,
        body: r.body ? JSON.stringify(r.body) : undefined,
      });

      check(`${r.label} → 403`, status === 403, `got ${status}`);
    }

    /* =========================================================
       2. The nav gate's input. The sidebar reads
       /business/me and calls hasModule("teams") on the result, so
       this is what the menu item is actually decided from.
       ========================================================= */

    const nonHolderMe = await api(nonHolderOwnerToken, "/api/business/me");

    check(
      "non-holder /business/me omits `teams` from enabledModules",
      nonHolderMe.status === 200 &&
        !(
          nonHolderMe.body?.tenant?.enabledModules || []
        ).includes("teams"),
      `enabledModules=${JSON.stringify(
        nonHolderMe.body?.tenant?.enabledModules,
      )}`,
    );

    /* The menu item itself is client-rendered, so assert the gate is
       still in the source rather than pretending to test the DOM. */
    const layout = readFileSync(join(ROOT, "app/business/layout.js"), "utf8");
    const navBlock = layout.slice(
      layout.indexOf("/business/team") - 400,
      layout.indexOf("/business/team") + 200,
    );

    check(
      "sidebar gates Team & Staff on hasModule(\"teams\")",
      navBlock.includes('hasModule("teams")'),
    );

    /* =========================================================
       3. Public roster - empty, not a 403. It is unauthenticated
          and feeds a storefront picker; an error there would break
          the page instead of hiding an option.
       ========================================================= */

    const nonHolderPublic = await api(null, `/api/tenant/${nonHolder.slug}/staff`);

    check(
      "non-holder public /api/tenant/:slug/staff → empty list",
      nonHolderPublic.status === 200 &&
        Array.isArray(nonHolderPublic.body?.staff) &&
        nonHolderPublic.body.staff.length === 0,
      `status=${nonHolderPublic.status} staff=${JSON.stringify(
        nonHolderPublic.body?.staff,
      )}`,
    );

    /* =========================================================
       4. Holder: nothing regressed.
       ========================================================= */

    console.log("\n--- holder keeps working ---");

    const holderTeam = await api(holderOwnerToken, "/api/business/team");

    check("holder GET /business/team → 200", holderTeam.status === 200, `got ${holderTeam.status}`);

    const holderStaffList = await api(holderOwnerToken, "/api/business/staff");

    check("holder GET /business/staff → 200", holderStaffList.status === 200, `got ${holderStaffList.status}`);

    const holderMe = await api(holderOwnerToken, "/api/business/me");

    check(
      "holder /business/me includes `teams`",
      holderMe.status === 200 &&
        (holderMe.body?.tenant?.enabledModules || []).includes("teams"),
    );

    const holderPublic = await api(null, `/api/tenant/${holder.slug}/staff`);

    check(
      "holder public /api/tenant/:slug/staff → non-empty",
      holderPublic.status === 200 && (holderPublic.body?.staff || []).length > 0,
      `staff=${JSON.stringify(holderPublic.body?.staff)}`,
    );

    /* =========================================================
       5. Role checks survived. requireModule's new `roles`
          argument must narrow the token check, not replace it.
       ========================================================= */

    console.log("\n--- role narrowing preserved ---");

    /* A temp staff user on the holder, so the role assertions run
       regardless of which tenants happen to employ staff today. The
       feature gate must not have replaced the owner-only check - that
       is the failure mode this section exists to catch. */
    await pool.query(
      `INSERT INTO users (id, "tenantId", name, role, phone, permissions, "isActive", "createdAt")
       VALUES ($1, $2, 'Harness Staff', 'staff', '+919000000001', $3::jsonb, true, $4)
       ON CONFLICT (id) DO NOTHING`,
      [
        staffId,
        holder.id,
        JSON.stringify(["orders:read", "orders:create"]),
        new Date().toISOString(),
      ],
    );

    const staffToken = tokenFor({
      id: staffId,
      tenantId: holder.id,
      role: "staff",
      name: "Harness Staff",
      email: "",
      phone: "+919000000001",
      permissions: ["orders:read", "orders:create"],
    });

    /* The holder's staff member reaches their own clock-in… */
    const own = await api(staffToken, "/api/business/team/attendance/me");

    check(
      "holder staff can still clock in (GET attendance/me → 200)",
      own.status === 200,
      `got ${own.status}`,
    );

    /* …but is still refused the owner-only members list. */
    const members = await api(staffToken, "/api/business/team");

    check(
      "holder staff still refused /business/team (owner-only kept)",
      members.status === 403,
      `got ${members.status}`,
    );

    /* The staff-keyed routes take the permissionKey branch, which must
       still admit a staff member holding the default orders grants. */
    const staffList = await api(staffToken, "/api/business/staff");

    check(
      "holder staff can read /business/staff (orders:read path intact)",
      staffList.status === 200,
      `got ${staffList.status}`,
    );

    /* And the manager-only attendance history must stay closed to staff. */
    const history = await api(
      staffToken,
      "/api/business/staff/attendance?from=2026-01-01&to=2026-01-31",
    );

    check(
      "holder staff refused the manager-only attendance history",
      history.status === 403,
      `got ${history.status}`,
    );

    /* A staff member on a NON-holder is refused the same clock-in the
       holder grants them - the feature gate, not the role, is the
       difference. This is Sunrise Café's Priya case, in miniature. */
    await pool.query(
      `UPDATE users SET "tenantId" = $1 WHERE id = $2`,
      [nonHolder.id, staffId],
    );

    const movedToken = tokenFor({
      id: staffId,
      tenantId: nonHolder.id,
      role: "staff",
      name: "Harness Staff",
      email: "",
      phone: "+919000000001",
      permissions: ["orders:read", "orders:create"],
    });

    const gatedClockIn = await api(
      movedToken,
      "/api/business/team/attendance/me",
    );

    check(
      "non-holder staff refused clock-in (feature gate, not role)",
      gatedClockIn.status === 403,
      `got ${gatedClockIn.status}`,
    );

    const gatedStaffList = await api(movedToken, "/api/business/staff");

    check(
      "non-holder staff refused /business/staff",
      gatedStaffList.status === 403,
      `got ${gatedStaffList.status}`,
    );

    /* Back off the non-holder before the kill-switch section so the
       public-roster assertions there see real data. */
    await dropTempStaff();

    /* =========================================================
       6. Global kill switch. features.status='disabled' must
          override an active activation.
       ========================================================= */

    console.log("\n--- global kill switch ---");

    await pool.query(`UPDATE features SET status = 'disabled' WHERE key = 'teams'`);

    const killed = await api(holderOwnerToken, "/api/business/team");

    check(
      "teams disabled globally → holder GET /business/team → 403",
      killed.status === 403,
      `got ${killed.status}`,
    );

    const killedPublic = await api(null, `/api/tenant/${holder.slug}/staff`);

    check(
      "teams disabled globally → public roster empty",
      killedPublic.status === 200 && (killedPublic.body?.staff || []).length === 0,
    );

    const killedMe = await api(holderOwnerToken, "/api/business/me");

    check(
      "teams disabled globally → hidden from enabledModules (menu hides)",
      killedMe.status === 200 &&
        !(killedMe.body?.tenant?.enabledModules || []).includes("teams"),
    );

    await pool.query(`UPDATE features SET status = $1 WHERE key = 'teams'`, [
      originalStatus,
    ]);

    const restored = await api(holderOwnerToken, "/api/business/team");

    check(
      "kill switch reverted → holder GET /business/team → 200",
      restored.status === 200,
      `got ${restored.status}`,
    );
  } finally {
    await dropTempStaff();

    await pool
      .query(`UPDATE features SET status = $1 WHERE key = 'teams'`, [
        originalStatus,
      ])
      .catch(() => {});

    await pool.end();
  }

  console.log(`\n${pass} passed, ${fail} failed\n`);

  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
