/**
 * Live end-to-end check for the Referral Partner & Team Commission System.
 *
 * Creates throwaway partners, an agent, a merchant and commissions against
 * the real database, drives them through the full lifecycle, and asserts the
 * arithmetic at each step:
 *
 *   register → approve → recruit agent → attribute merchant
 *   → book commission (twice, to prove idempotency)
 *   → qualify after the hold window → payout batch → approve → mark paid
 *   → reverse (paid) and prove the clawback nets to zero
 *
 * Everything it creates is removed in the finally block, and the commission
 * settings row is restored to whatever it was before the run.
 *
 * Usage: node --env-file=.env scripts/verify-partners.mjs
 */

import { v4 as uuid } from "uuid";

const {
  registerPartner,
  approvePartnerAccount,
  createTeamMember,
  bindMerchantReferral,
  parseReferralCookie,
  getPartnerSettings,
  getPartnerAccountById,
} = await import("../lib/partners.js");

const {
  calculateCommissionsForPayment,
  qualifyPendingCommissions,
  reverseCommissionsForPayment,
  getCommissionTotals,
  listAllCommissions,
} = await import("../lib/partner-commission.js");

const {
  createPayoutBatch,
  approvePayout,
  markPayoutPaid,
} = await import("../lib/partner-payouts.js");

const { getDb, ensureSchema } = await import("../lib/mongodb.js");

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

function money(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

const db = getDb();

const runId = uuid().slice(0, 8);

const partnerPhone = `90000${Math.floor(10000 + Math.random() * 89999)}`.slice(0, 10);
const agentPhone = `80000${Math.floor(10000 + Math.random() * 89999)}`.slice(0, 10);

const tenantA = uuid();
const tenantB = uuid();

let partnerAccount = null;
let agentAccount = null;
let originalSettings = null;

const PERIOD = "1999-12";

async function main() {
  await ensureSchema();

  originalSettings = await getPartnerSettings();

  /* Fast, deterministic test settings. */
  await db.query(
    `UPDATE partner_commission_settings
     SET settings = jsonb_set(jsonb_set(settings, '{qualificationHoldDays}', '0'), '{payoutMinimum}', '0'),
         "updatedAt" = NOW()::text
     WHERE id = 'default'`,
  );

  /* Throwaway merchants. */
  for (const [id, slug] of [
    [tenantA, `verify-partner-a-${runId}`],
    [tenantB, `verify-partner-b-${runId}`],
  ]) {
    await db.query(
      `INSERT INTO tenants (id, slug, name) VALUES ($1, $2, $3)`,
      [id, slug, `Verify Partner ${slug}`],
    );
  }

  /* A real catalog feature so the commissionable base resolves. We read
   * its price and pass exactly that as the collected amount, so the base
   * is deterministic without ever mutating the catalog. */
  const { rows: featureRows } = await db.query(
    `SELECT key, "yearlyPrice" FROM features WHERE "yearlyPrice" > 0 ORDER BY key LIMIT 1`,
  );

  if (!featureRows[0]) {
    throw new Error("No priced feature found; cannot compute a commission base.");
  }

  const featureKeys = [featureRows[0].key];
  const payAmount = Number(featureRows[0].yearlyPrice);
  const expectedAgent = money(payAmount * 0.15);
  const expectedOwner = money(payAmount * 0.05);

  /* ============================================================
     REGISTRATION + APPROVAL
     ============================================================ */

  const pending = await registerPartner({
    name: "Verify Partner",
    phone: partnerPhone,
  });

  check("partner registers", pending.ok, pending.error);

  partnerAccount = pending.account;

  check(
    "new partner defaults to pending_approval",
    partnerAccount?.status === "pending_approval",
    partnerAccount?.status,
  );

  check("partner has a referral code", Boolean(partnerAccount?.referralCode));

  /* An inactive account must not attribute a merchant. */
  const beforeApproval = await bindMerchantReferral({
    tenantId: tenantA,
    ownerPhone: "1234567890",
    code: partnerAccount.referralCode,
  });

  check(
    "pending partner cannot attribute a merchant",
    beforeApproval.ok === false,
    JSON.stringify(beforeApproval),
  );

  const approved = await approvePartnerAccount(partnerAccount.id, { id: "verify" });

  check("admin approves partner", approved.ok, approved.error);

  partnerAccount = approved.account;

  check("approved partner is active", partnerAccount.status === "active");

  /* ============================================================
     TEAM RECRUITMENT
     ============================================================ */

  const agent = await createTeamMember({
    recruiter: partnerAccount,
    accountType: "agent",
    name: "Verify Agent",
    phone: agentPhone,
  });

  check("partner recruits an agent", agent.ok, agent.error);

  agentAccount = agent.account;

  check(
    "agent is wired to the team owner",
    agentAccount?.teamOwnerId === partnerAccount.id,
    agentAccount?.teamOwnerId,
  );

  const dup = await createTeamMember({
    recruiter: partnerAccount,
    accountType: "agent",
    name: "Duplicate",
    phone: agentPhone,
  });

  check("duplicate phone is rejected", dup.ok === false);

  /* ============================================================
     MERCHANT ATTRIBUTION
     ============================================================ */

  const selfRef = await bindMerchantReferral({
    tenantId: tenantA,
    ownerPhone: partnerAccount.phone,
    code: partnerAccount.referralCode,
  });

  check("self-referral is rejected", selfRef.ok === false, JSON.stringify(selfRef));

  const bound = await bindMerchantReferral({
    tenantId: tenantA,
    ownerPhone: "9998887776",
    code: agentAccount.referralCode,
  });

  check("merchant attributed to agent code", bound.ok && bound.attributed, JSON.stringify(bound));

  const boundAgain = await bindMerchantReferral({
    tenantId: tenantA,
    ownerPhone: "9998887776",
    code: partnerAccount.referralCode,
  });

  check(
    "a merchant cannot be re-attributed",
    boundAgain.ok && boundAgain.attributed === false,
    JSON.stringify(boundAgain),
  );

  /* Cookie parsing: `CODE~ts` and the legacy plain `CODE`. */
  check(
    "cookie parses CODE~timestamp",
    parseReferralCookie("abc12345~1760000000000").code === "ABC12345" &&
      parseReferralCookie("abc12345~1760000000000").clickedAt === 1760000000000,
    JSON.stringify(parseReferralCookie("abc12345~1760000000000")),
  );

  check(
    "legacy plain-code cookie parses with no click time",
    parseReferralCookie("abc12345").code === "ABC12345" &&
      parseReferralCookie("abc12345").clickedAt === null,
    JSON.stringify(parseReferralCookie("abc12345")),
  );

  check(
    "a garbage click time is ignored, not fatal",
    parseReferralCookie("abc12345~notanumber").clickedAt === null,
  );

  /* Attribution window: an ancient click is refused, a fresh one binds. */
  const staleClick = await bindMerchantReferral({
    tenantId: tenantB,
    ownerPhone: "7776665554",
    code: partnerAccount.referralCode,
    clickedAt: Date.now() - 31 * 24 * 60 * 60 * 1000,
  });

  check(
    "a click older than the window is refused",
    staleClick.ok === false && staleClick.expired === true,
    JSON.stringify(staleClick),
  );

  const freshClick = await bindMerchantReferral({
    tenantId: tenantB,
    ownerPhone: "7776665554",
    code: partnerAccount.referralCode,
    clickedAt: Date.now(),
  });

  check(
    "a fresh click binds",
    freshClick.ok && freshClick.attributed,
    JSON.stringify(freshClick),
  );

  /* ============================================================
     COMMISSION BOOKING (idempotent)
     ============================================================ */

  const first = await calculateCommissionsForPayment({
    tenantId: tenantA,
    sourceType: "feature_payment",
    sourceRequestId: `verify-feature-${runId}`,
    amount: payAmount,
    featureKeys,
  });

  check("feature payment books commissions", first.ok && first.commissions.length === 2, JSON.stringify(first.skipped));

  const agentRow = first.commissions.find((row) => row.type === "agent");
  const ownerRow = first.commissions.find((row) => row.type === "team_owner");

  check(
    "agent earns 15%",
    money(agentRow?.amount) === expectedAgent,
    `${agentRow?.amount} vs ${expectedAgent}`,
  );

  check(
    "team owner earns 5%",
    money(ownerRow?.amount) === expectedOwner,
    `${ownerRow?.amount} vs ${expectedOwner}`,
  );

  const second = await calculateCommissionsForPayment({
    tenantId: tenantA,
    sourceType: "feature_payment",
    sourceRequestId: `verify-feature-${runId}`,
    amount: payAmount,
    featureKeys,
  });

  check(
    "re-booking the same payment creates nothing",
    second.commissions.length === 0,
    String(second.commissions.length),
  );

  /* Subscription payment is a separate source and books independently. */
  const sub = await calculateCommissionsForPayment({
    tenantId: tenantA,
    sourceType: "subscription_payment",
    sourceRequestId: `verify-sub-${runId}`,
    amount: 500,
  });

  check(
    "subscription payment books commissions at 15% / 5%",
    sub.ok &&
      sub.commissions.length === 2 &&
      money(sub.commissions.find((r) => r.type === "agent")?.amount) === 75 &&
      money(sub.commissions.find((r) => r.type === "team_owner")?.amount) === 25,
    JSON.stringify(sub.commissions.map((r) => [r.type, r.amount])),
  );

  /* ============================================================
     QUALIFICATION + PAYOUT
     ============================================================ */

  /* Scope the sweep and the batch to our throwaway accounts so the run
   * cannot touch commissions belonging to anyone else in the database. */
  const scopeIds = [agentAccount.id, partnerAccount.id];

  const qualified = await qualifyPendingCommissions({ accountIds: scopeIds });

  check("hold sweep qualifies pending commissions", qualified.qualified >= 4, String(qualified.qualified));

  const batch = await createPayoutBatch({ periodMonth: PERIOD, createdBy: "verify", accountIds: scopeIds });

  check("payout batch created two payouts", batch.payouts.length === 2, String(batch.payouts.length));

  const agentPayout = batch.payouts.find((p) => p.accountId === agentAccount.id);
  const ownerPayout = batch.payouts.find((p) => p.accountId === partnerAccount.id);

  const expectedAgentPayout = money(expectedAgent + 75);
  const expectedOwnerPayout = money(expectedOwner + 25);

  check(
    `agent payout is ${expectedAgentPayout} (feature + subscription)`,
    money(agentPayout?.amount) === expectedAgentPayout,
    String(agentPayout?.amount),
  );

  check(
    `owner payout is ${expectedOwnerPayout} (feature + subscription)`,
    money(ownerPayout?.amount) === expectedOwnerPayout,
    String(ownerPayout?.amount),
  );

  const batchAgain = await createPayoutBatch({ periodMonth: PERIOD, createdBy: "verify", accountIds: scopeIds });

  check("a second batch for the period is a no-op", batchAgain.payouts.length === 0);

  const approvedPayout = await approvePayout(agentPayout.id, { id: "verify" });

  check("payout approved", approvedPayout.ok, approvedPayout.error);

  const paid = await markPayoutPaid(agentPayout.id, { reference: "verify-ref" });

  check("payout marked paid", paid.ok, paid.error);

  const agentTotals = await getCommissionTotals(agentAccount.id);

  check(
    "agent totals after payout: paid in full, nothing available",
    money(agentTotals.paid) === expectedAgentPayout && money(agentTotals.available) === 0,
    JSON.stringify(agentTotals),
  );

  /* ============================================================
     REVERSAL / CLAWBACK
     ============================================================ */

  const reversed = await reverseCommissionsForPayment({
    sourceType: "feature_payment",
    sourceRequestId: `verify-feature-${runId}`,
    reason: "verify reversal",
  });

  check("reversal touches both commissions", reversed.reversed.length === 2, String(reversed.reversed.length));

  const agentAfter = await getCommissionTotals(agentAccount.id);

  check(
    "paid-then-reversed agent nets to the subscription remainder",
    money(agentAfter.paid) === expectedAgentPayout &&
      money(agentAfter.available) === -expectedAgent &&
      money(agentAfter.earned) === 75,
    JSON.stringify(agentAfter),
  );

  const ownerAfter = await getCommissionTotals(partnerAccount.id);

  check(
    "unpaid-then-reversed owner keeps only the subscription share",
    money(ownerAfter.paid) === 0 && money(ownerAfter.available) === 25,
    JSON.stringify(ownerAfter),
  );

  /* A clawback should not produce a payout until a future positive offsets it. */
  const clawbackBatch = await createPayoutBatch({ periodMonth: "2000-01", createdBy: "verify", accountIds: scopeIds });

  check(
    "net-negative account yields no payout",
    clawbackBatch.payouts.every((p) => p.accountId !== agentAccount.id),
    JSON.stringify(clawbackBatch.payouts.map((p) => p.accountId)),
  );

  /* ============================================================
     READS
     ============================================================ */

  const all = await listAllCommissions({ tenantId: tenantA, limit: 100 });

  check("commission ledger is readable", all.length >= 5, String(all.length));

  const reloaded = await getPartnerAccountById(partnerAccount.id);

  check("account lookup round-trips", reloaded?.id === partnerAccount.id);
}

async function cleanup() {
  try {
    const accountIds = [partnerAccount?.id, agentAccount?.id].filter(Boolean);

    await db.query(`DELETE FROM commissions WHERE "tenantId" = ANY($1::text[]) OR "accountId" = ANY($2::text[])`, [
      [tenantA, tenantB],
      accountIds,
    ]);

    await db.query(`DELETE FROM payouts WHERE "accountId" = ANY($1::text[])`, [accountIds]);

    await db.query(`DELETE FROM merchant_referrals WHERE "tenantId" = ANY($1::text[])`, [[tenantA, tenantB]]);

    await db.query(`DELETE FROM partner_accounts WHERE id = ANY($1::text[])`, [accountIds]);

    await db.query(`DELETE FROM tenants WHERE id = ANY($1::text[])`, [[tenantA, tenantB]]);

    if (originalSettings) {
      await db.query(
        `UPDATE partner_commission_settings SET settings = $1::jsonb, "updatedAt" = NOW()::text WHERE id = 'default'`,
        [JSON.stringify(originalSettings)],
      );
    }
  } catch (error) {
    console.error("Cleanup error:", error);
  }
}

try {
  await main();
} catch (error) {
  failed += 1;
  console.error("❌ Verification threw:", error);
} finally {
  await cleanup();
  await db.end();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
