/**
 * Walks the real customer journey for a real customer on a real tenant.
 *
 * Read-only: this asserts what the customer would see and share, without
 * creating referrals or moving money. Binding and payout stay covered by
 * scripts/verify-referrals.mjs, which owns setup/teardown.
 *
 * Usage: node --env-file=.env scripts/demo-referral-journey.mjs [slug] [phone]
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const TENANT_SLUG = process.argv[2] || "hayatrestaurent";
const CUSTOMER_PHONE = process.argv[3] || "8769886969";

const { default: pg } = await import("pg");
const { signToken } = await import("../lib/auth.js");

const db = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.PG_CONNECTION_STRING,
});

function api(path, { token, body, method } = {}) {
  return fetch(`${BASE_URL}${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).then(async (res) => ({
    status: res.status,
    body: await res.json().catch(() => ({})),
  }));
}

function line(label, value) {
  console.log(`  ${String(label).padEnd(26)} ${value}`);
}

try {
  const { rows: t } = await db.query(`SELECT id, slug, name FROM tenants WHERE slug = $1`, [
    TENANT_SLUG,
  ]);

  if (!t[0]) throw new Error(`No tenant "${TENANT_SLUG}"`);

  const tenant = t[0];

  const { rows: c } = await db.query(
    `SELECT id, phone, name, "referralCode", "isActive"
       FROM customers
      WHERE "tenantId" = $1 AND phone LIKE $2 AND "isActive" = true
      LIMIT 1`,
    [tenant.id, `%${CUSTOMER_PHONE}%`],
  );

  if (!c[0]) throw new Error(`No active customer "${CUSTOMER_PHONE}" on ${TENANT_SLUG}`);

  const customer = c[0];

  console.log(`\n${"=".repeat(64)}`);
  console.log(`  ${tenant.name || tenant.slug}  —  ${customer.name} (${customer.phone})`);
  console.log(`${"=".repeat(64)}`);

  /* Mirror signCustomerToken in app/api/_lib/customer-auth.js, which cannot be
     imported here (it pulls next/server via an extensionless specifier). */
  const token = signToken({
    role: "customer",
    customerId: customer.id,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    tenantName: tenant.name,
    phone: customer.phone,
    name: customer.name,
  });

  /* ---- SCREEN 1: Account → Referrals tab -------------------------- */

  console.log("\n[1] Customer opens Account → Referrals tab");
  console.log("    GET /api/customer/referrals\n");

  const summary = await api("/api/customer/referrals", { token });

  /* Read in step 5 as well, so keep it in scope. */
  const d = summary.body;

  if (summary.status !== 200) {
    console.log(`    HTTP ${summary.status} — ${JSON.stringify(summary.body)}`);
  } else {

    line("program active", d.isActive ? "yes" : "NO — tab will say 'no program'");
    line("their code", d.code);
    line("friends joined", d.stats?.total ?? 0);
    line("rewards credited", `${d.stats?.credited ?? 0} (${fmt(d.stats?.creditedAmount)})`);

    if (d.program) {
      line("referrer earns", fmt(d.program.referrerRewardAmount));
      line("referred earns", fmt(d.program.referredRewardAmount));
      line("min order value", fmt(d.program.minOrderValue));
      line("qualifies on", d.program.qualifiesOn);
      line("must be paid", d.program.requirePaid ? "yes" : "no");
    }
  }

  /* ---- SCREEN 2: they tap "Share your code" ----------------------- */

  console.log("\n[2] They tap Share your code");
  console.log("    POST /api/customer/referrals/share\n");

  const share = await api("/api/customer/referrals/share", { token, method: "POST" });

  if (share.status === 200) {
    line("link to send", share.body.url);
    console.log("\n  WhatsApp message:");
    console.log(`  ┌${"─".repeat(60)}`);
    for (const l of wrap(share.body.message, 58)) console.log(`  │ ${l}`);
    console.log(`  └${"─".repeat(60)}`);
  } else {
    console.log(`    HTTP ${share.status} — ${JSON.stringify(share.body)}`);
  }

  /* ---- SCREEN 3: the friend opens that link ----------------------- */

  console.log("\n[3] Friend opens the link, then taps Sign in");
  console.log(`    ${share.body?.url || "(no link)"}`);
  console.log("\n    The code is captured silently. On the login screen the");
  console.log("    'Referral code' box is already open and pre-filled:");
  console.log(`      ┌${"─".repeat(60)}`);
  console.log(`      │  Mobile number   [ 9876543210        ]`);
  console.log(`      │  Referral code   [ ${(share.body?.code || customer.referralCode || "").padEnd(23)}]`);
  console.log(`      │  ✓ Invited by ${String(customer.name || "a friend").split(" ")[0]}`);
  console.log(`      │                  [ Send OTP ]`);
  console.log(`      └${"─".repeat(60)}`);

  /* ---- SCREEN 3b: or the friend types the code instead ------------ */

  console.log("\n[4] Friend got only the code as text — taps 'Have a referral code?'");

  const good = await api("/api/customer/referrals/validate", {
    body: { tenantSlug: TENANT_SLUG, code: share.body?.code || customer.referralCode },
  });

  line("validation response", JSON.stringify(good.body));

  const sloppy = await api("/api/customer/referrals/validate", {
    body: { tenantSlug: TENANT_SLUG, code: `  ${(share.body?.code || "").toLowerCase()} ` },
  });

  line("same code, messy input", sloppy.body?.valid ? "still accepted ✓" : "REJECTED ✗");

  /* A code is per-store. Confirm it does not leak across tenants. */
  const { rows: other } = await db.query(
    `SELECT slug FROM tenants WHERE slug <> $1 ORDER BY slug LIMIT 1`,
    [TENANT_SLUG],
  );

  if (other[0]) {
    const cross = await api("/api/customer/referrals/validate", {
      body: { tenantSlug: other[0].slug, code: share.body?.code || customer.referralCode },
    });

    line(`same code on ${other[0].slug}`, cross.body?.valid ? "ACCEPTED ✗ leak!" : "rejected ✓ (per-store)");
  }

  /* ---- What actually pays out ------------------------------------- */

  console.log("\n[5] Where the money moves");
  const program = d?.program || {};
  const referrer = String(customer.name || "the referrer").split(" ")[0];
  const minimum = fmt(program.minOrderValue || 0);

  console.log(`  ${"─".repeat(62)}`);
  console.log(`  Friend signs up with ${share.body?.code}  → referral row, status "pending"`);
  console.log(`  Friend completes ${program.qualifiesOn === "both" ? "an order or booking" : `a ${program.qualifiesOn}`}`);
  if (program.requirePaid) console.log(`  ...and pays it (program requires payment)`);
  if (Number(program.minOrderValue) > 0) console.log(`  ...of ${minimum} or more`);

  console.log(`    → ${fmt(program.referredRewardAmount)} to the FRIEND's wallet`);
  console.log(`    → ${fmt(program.referrerRewardAmount)} to ${referrer}'s wallet`);
  console.log(`    → referral flips to "credited"`);
  console.log(`  Window: ${program.attributionWindowDays} days from signup, then it expires`);
  console.log(`  ${"─".repeat(62)}`);

  console.log("\n[6] Screen 1 again — the same tab now shows the result\n");
  console.log(`      Friends ${d?.stats?.total ?? 0}   Rewarded ${d?.stats?.credited ?? 0}   Earned ${fmt(d?.stats?.earned)}`);
  console.log(`      ─────────────────────────────────────────────`);
  console.log(`      ${share.body?.code}  Your friend   ✓ Reward credited   ${fmt(program.referrerRewardAmount)}`);
} catch (error) {
  console.error("\nharness error:", error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}

function fmt(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

function wrap(text, width) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let line = "";

  for (const word of words) {
    if ((line + word).length > width) {
      lines.push(line.trim());
      line = "";
    }

    line += `${word} `;
  }

  if (line.trim()) lines.push(line.trim());

  return lines.length ? lines : [""];
}