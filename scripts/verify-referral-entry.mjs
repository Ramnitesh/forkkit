/**
 * Live check of the CUSTOMER-facing side of the referral feature — the part a
 * customer actually touches.
 *
 * The gap this guards: a referral code existed but there was nowhere to type
 * one. The only entry point was a `?ref=` link, so the extremely common case
 * of a friend forwarding "use my code ABC123" as plain text over WhatsApp was
 * a dead end. It also guards the three ways the shared link itself was broken:
 * a hostless `/t/<slug>` path (does not resolve on the canonical subdomain),
 * a message with no link at all, and a capture step that parsed the pathname
 * for `/t/<slug>` when a tenant subdomain's pathname is just "/".
 *
 * Usage: node --env-file=.env scripts/verify-referral-entry.mjs
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const ROOT_DOMAIN = "indocia.in";

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`✅ PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`❌ FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const { default: pg } = await import("pg");
const { signToken } = await import("../lib/auth.js");

/*
 * Mirrors signCustomerToken() in app/api/_lib/customer-auth.js.
 *
 * That module cannot be imported here: it pulls in `next/server` with an
 * extensionless specifier that only webpack resolves, so plain node fails to
 * load it. lib/auth.js does import cleanly, and signCustomerToken is a thin
 * wrapper over its signToken. The claim list is duplicated rather than shared.
 * If it ever drifts, the token stops verifying and every authenticated check
 * below fails with a 401 — loudly, not silently.
 */
function customerToken(customer, tenant) {
  return signToken({
    role: "customer",
    customerId: customer.id,
    tenantId: customer.tenantId,
    tenantSlug: tenant?.slug || null,
    tenantName: tenant?.name || null,
    phone: customer.phone,
    name: customer.name || null,
  });
}

const db = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.PG_CONNECTION_STRING,
});

let tenantId = null;
let tenantSlug = null;
const createdCustomerIds = [];
const code = "JOINME7";

function api(path, { token, body, method } = {}) {
  const verb = method || (body ? "POST" : "GET");

  return fetch(`${BASE_URL}${path}`, {
    method: verb,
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

/*
 * Strips comments before asserting on source text.
 *
 * Two of the checks below failed on the first run for this reason alone: the
 * capture component *explains in a comment* that it no longer reads
 * window.location.pathname, and the assertion for "does not read the pathname"
 * matched that comment. Asserting on prose is how a source check passes or
 * fails for the wrong reason, so strip the prose first and test the code.
 */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

async function createCustomer(phone, name) {
  const id = `verify-entry-${phone}`;

  createdCustomerIds.push(id);

  await db.query(
    `
      INSERT INTO customers (id, "tenantId", phone, name, "referralCode", "isActive", "createdAt")
      VALUES ($1, $2, $3, $4, $5, true, $6)
      ON CONFLICT (id) DO UPDATE
        SET name = EXCLUDED.name,
            "referralCode" = EXCLUDED."referralCode",
            "isActive" = true
    `,
    [id, tenantId, phone, name, code, new Date().toISOString()],
  );

  return id;
}

function customerTokenFor(id, phone, name) {
  return customerToken(
    { id, tenantId, phone, name },
    { id: tenantId, slug: tenantSlug, name: "Classic" },
  );
}

try {
  const { rows: tenantRows } = await db.query(
    `SELECT id, slug FROM tenants ORDER BY id LIMIT 1`,
  );

  if (!tenantRows[0]) throw new Error("No tenants found — run the seed first");

  tenantId = tenantRows[0].id;
  tenantSlug = tenantRows[0].slug;

  /* One customer holds the code — customers_referral_code_idx is unique per
     (tenantId, referralCode), which is the guard that stops two customers
     answering to the same code. */
  await createCustomer("9990001001", "Riya Kapoor");

  /* --- CODE VALIDATION ------------------------------------------------
     The field that did not exist. Checked before the customer has an
     account, so this must work with no token at all. */

  const valid = await api("/api/customer/referrals/validate", {
    body: { tenantSlug, code },
  });

  check(
    "a typed code validates with no auth",
    valid.status === 200 && valid.body?.valid === true,
    `status ${valid.status} ${JSON.stringify(valid.body)}`,
  );

  check(
    "validation confirms who invited, by first name only",
    valid.body?.invitedBy === "Riya",
    `invitedBy ${JSON.stringify(valid.body?.invitedBy)}`,
  );

  check(
    "validation never returns the full name",
    valid.body?.invitedBy !== "Riya Kapoor",
  );

  /* WhatsApp hands people codes in whatever case the sender used. */
  const lowercase = await api("/api/customer/referrals/validate", {
    body: { tenantSlug, code: code.toLowerCase() },
  });

  check(
    "a lowercase code still validates",
    lowercase.body?.valid === true,
    JSON.stringify(lowercase.body),
  );

  const messy = await api("/api/customer/referrals/validate", {
    body: { tenantSlug, code: ` join-me7 ` },
  });

  check(
    "stray spaces and hyphens are tolerated",
    messy.body?.valid === true,
    JSON.stringify(messy.body),
  );

  const bogus = await api("/api/customer/referrals/validate", {
    body: { tenantSlug, code: "ZZZZZZ" },
  });

  check(
    "an unknown code is rejected, not thrown",
    bogus.status === 200 && bogus.body?.valid === false,
    `status ${bogus.status} ${JSON.stringify(bogus.body)}`,
  );

  check(
    "the rejection explains itself instead of failing silently",
    typeof bogus.body?.error === "string" && bogus.body.error.length > 0,
    JSON.stringify(bogus.body),
  );

  const empty = await api("/api/customer/referrals/validate", {
    body: { tenantSlug, code: "" },
  });

  check(
    "an empty code is rejected without a 500",
    empty.status === 200 && empty.body?.valid === false,
    `status ${empty.status} ${JSON.stringify(empty.body)}`,
  );

  const noSlug = await api("/api/customer/referrals/validate", {
    body: { code },
  });

  check("a missing tenantSlug is a 400, not a crash", noSlug.status === 400, `status ${noSlug.status}`);

  const badSlug = await api("/api/customer/referrals/validate", {
    body: { tenantSlug: "no-such-store-xyz", code },
  });

  check("an unknown store is a 404", badSlug.status === 404, `status ${badSlug.status}`);

  /* --- THE SHARED LINK -------------------------------------------------
     A shared link has to survive leaving the app. The canonical storefront
     is a subdomain, where a hostless `/t/<slug>` path does not resolve. */

  const customerToken = customerTokenFor(
    createdCustomerIds[0],
    "9990001001",
    "Riya Kapoor",
  );

  const summary = await api("/api/customer/referrals", { token: customerToken });

  check(
    "the referrer can read their own code",
    summary.status === 200 && summary.body?.code === code,
    `status ${summary.status} ${JSON.stringify(summary.body).slice(0, 160)}`,
  );

  const shareUrl = summary.body?.shareUrl;

  check("a share link is produced", typeof shareUrl === "string" && shareUrl.length > 0, String(shareUrl));

  check(
    "the share link is a FULL canonical origin, not a hostless path",
    typeof shareUrl === "string" && shareUrl.startsWith(`https://${tenantSlug}.${ROOT_DOMAIN}`),
    String(shareUrl),
  );

  check(
    "the share link carries the code as ?ref=",
    typeof shareUrl === "string" && shareUrl.includes(`?ref=${code}`),
    String(shareUrl),
  );

  /* --- THE SHARE MESSAGE ----------------------------------------------
     A code forwarded as plain text has to be enough on its own, and a link
     has to be in the message rather than only in a field. */

  const share = await api("/api/customer/referrals/share", {
    token: customerToken,
    method: "POST",
  });

  check(
    "the share endpoint responds",
    share.status === 200,
    `status ${share.status} ${JSON.stringify(share.body).slice(0, 160)}`,
  );

  const message = share.body?.message || "";

  check("the message includes the typeable code", message.includes(code), message);

  check(
    "the message includes a usable link too",
    message.includes(`https://${tenantSlug}.${ROOT_DOMAIN}`) && message.includes("?ref="),
    message,
  );

  check(
    "the share link returned alongside it is canonical",
    typeof share.body?.url === "string" &&
      share.body.url.startsWith(`https://${tenantSlug}.${ROOT_DOMAIN}`),
    String(share.body?.url),
  );

  /* --- THE CAPTURE PATH ------------------------------------------------
     The bug: ?ref= was read out of window.location.pathname looking for
     /t/<slug>. On the canonical tenant subdomain the pathname is "/", so a
     shared link was silently dropped. The slug is now a prop. Assert the
     capture keys off the prop and never off the pathname. */

  const { readFileSync } = await import("node:fs");

  const captureSrc = stripComments(
    readFileSync(
      new URL("../components/slug/referral-capture.jsx", import.meta.url),
      "utf8",
    ),
  );

  check(
    "capture takes the slug as a prop",
    /export default function ReferralCapture\(\{\s*slug\s*\}\)/.test(captureSrc),
  );

  check(
    "capture no longer parses the pathname for a slug",
    !/location\.pathname/.test(captureSrc),
    "still reads window.location.pathname — dead on a tenant subdomain",
  );

  check(
    "capture reads ?ref= off the query string",
    /URLSearchParams\(window\.location\.search\)\s*\.get\(["']ref["']\)/.test(
      captureSrc,
    ),
  );

  const layoutSrc = readFileSync(
    new URL("../app/t/[slug]/layout.js", import.meta.url),
    "utf8",
  );

  check(
    "the tenant layout passes the slug down",
    /<ReferralCapture\s+slug=\{slug\}\s*\/>/.test(layoutSrc),
  );

  /* --- THE ENTRY FIELD ITSELF ----------------------------------------- */

  const accountSrc = readFileSync(
    new URL("../app/t/[slug]/account/page.js", import.meta.url),
    "utf8",
  );

  check(
    "the login form offers a referral code field",
    /customer-referral/.test(accountSrc) && /Have a referral code\?/.test(accountSrc),
  );

  check(
    "the field is wired to the validate endpoint",
    accountSrc.includes("/api/customer/referrals/validate"),
  );

  /* A code typed by hand has to reach the verify request, not only live in
     the box — the OTP step is a separate render and reads storage. */
  check(
    "a hand-typed code is persisted for the OTP step",
    /commitReferralInput/.test(accountSrc) &&
      accountSrc.includes(`indocia-referral-\${slug}`),
  );

  check(
    "a link-captured code pre-fills the field",
    /setReferralInput\(captured\)/.test(accountSrc),
  );

  /* The share message used to be written twice — once in the client, once
     behind the endpoint — and the two drifted. The client must now ask the
     endpoint rather than assemble its own sentence. */
  const accountCode = stripComments(accountSrc);

  check(
    "the share text has a single source of truth",
    accountCode.includes("/api/customer/referrals/share") &&
      !/Join me with my referral code/.test(accountCode),
    "client still assembles its own share message",
  );

  check(
    "the native share sheet is not handed the link twice",
    /navigator\.share\(\{[^}]*text: message[^}]*\}\)/.test(accountCode) &&
      !/navigator\.share\(\{[^}]*url/.test(accountCode),
  );
} catch (error) {
  failed += 1;
  console.log(`❌ FAIL  harness error — ${error?.message}`);
  console.error(error);
} finally {
  try {
    if (createdCustomerIds.length) {
      await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [createdCustomerIds]);
    }

    console.log("\ncleanup done");
  } catch (cleanupError) {
    console.error("cleanup error:", cleanupError);
  }

  await db.end();

  console.log(`\n${passed} passed, ${failed} failed`);

  process.exit(failed === 0 ? 0 : 1);
}