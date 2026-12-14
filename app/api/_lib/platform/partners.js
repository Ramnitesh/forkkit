/*
 * Partners, commissions and payouts. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import { getDb } from "@/lib/core/mongodb";
import { logPlatformAction, PLATFORM_AUDIT_ACTIONS } from "@/lib/platform/platform-audit";
import {
  listPartnerAccounts,
  listPartnerTeamsWithReferrals,
  registerPartner,
  getPartnerAccountById,
  findTenantForOwnerPhone,
  approvePartnerAccount,
  rejectPartnerAccount,
  setPartnerAccountStatus,
  getPartnerSettings,
  updatePartnerSettings,
} from "@/lib/partner/partners";
import { listAllCommissions, reverseCommissionsForPayment } from "@/lib/partner/partner-commission";
import {
  createPayoutBatch,
  approvePayout,
  markPayoutPaid,
  rejectPayout,
  listPayouts,
  getPayoutCommissions,
} from "@/lib/partner/partner-payouts";
import { json } from "@/api/_lib/platform/shared";

export async function partnersGet(context) {
  const { url, db, action, tenantId } = context;

  /* =====================================================
     PARTNERS
  ===================================================== */

  if (action === "partners") {
    const result = await listPartnerAccounts({
      status: url.searchParams.get("status"),
      accountType: url.searchParams.get("accountType"),
      search: url.searchParams.get("search"),
      limit: url.searchParams.get("limit"),
      offset: url.searchParams.get("offset"),
    });

    return json(result);
  }

  /* The team tree: every partner, their managers/agents, and the
     merchants each of them referred. */
  if (action === "partner-teams") {
    const result = await listPartnerTeamsWithReferrals({
      limit: url.searchParams.get("limit"),
    });

    return json(result);
  }

  if (action === "partner-overview") {
    const db = getDb();

    const [accountStats, commissionStats, payoutStats] = await Promise.all([
      db.query(`
          SELECT
            COUNT(*)::integer AS total,
            COUNT(*) FILTER (WHERE "accountType" = 'partner')::integer AS partners,
            COUNT(*) FILTER (WHERE "accountType" = 'manager')::integer AS managers,
            COUNT(*) FILTER (WHERE "accountType" = 'agent')::integer AS agents,
            COUNT(*) FILTER (WHERE status = 'pending_approval')::integer AS "pendingApproval",
            COUNT(*) FILTER (WHERE status = 'suspended')::integer AS suspended
          FROM partner_accounts
        `),

      db.query(`
          SELECT
            COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
            COALESCE(SUM(amount) FILTER (WHERE status IN ('qualified', 'payable')), 0) AS available,
            COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
            COALESCE(SUM(amount) FILTER (WHERE status = 'reversed' AND "reversalOfId" IS NULL), 0) AS reversed
          FROM commissions
        `),

      db.query(`
          SELECT
            COUNT(*) FILTER (WHERE status = 'pending')::integer AS "pendingPayouts",
            COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS "pendingAmount"
          FROM payouts
        `),
    ]);

    return json({
      accounts: accountStats.rows[0] || {},
      commissions: commissionStats.rows[0] || {},
      payouts: payoutStats.rows[0] || {},
      settings: await getPartnerSettings(),
    });
  }

  if (action === "partner-commissions") {
    const commissions = await listAllCommissions({
      status: url.searchParams.get("status"),
      accountId: url.searchParams.get("accountId"),
      tenantId: url.searchParams.get("tenantId"),
      limit: url.searchParams.get("limit"),
    });

    return json({ commissions });
  }

  if (action === "partner-payouts") {
    const payouts = await listPayouts({
      status: url.searchParams.get("status"),
      periodMonth: url.searchParams.get("periodMonth"),
      accountId: url.searchParams.get("accountId"),
    });

    return json({ payouts });
  }

  if (action === "partner-payout-commissions") {
    const payoutId = url.searchParams.get("payoutId");

    if (!payoutId) {
      return json({ error: "payoutId is required." }, 400);
    }

    return json({ commissions: await getPayoutCommissions(payoutId) });
  }

  if (action === "partner-commission-settings") {
    return json({ settings: await getPartnerSettings() });
  }
}

export async function partnersPost(context) {
  const { body, auth, action } = context;

  /* =====================================================
     CREATE PARTNER (admin-invited)
  ===================================================== */

  if (action === "create-partner") {
    /*
     * An admin may add a store owner as a partner on the SAME phone the
     * owner already uses for their store. The two logins live in
     * separate tables (`users` vs `partner_accounts`), so the number can
     * legitimately exist in both. When no tenant is passed we look the
     * owner up by phone and link the two identities.
     */
    const tenant = body.tenantId
      ? { id: body.tenantId }
      : await findTenantForOwnerPhone(body.phone).catch(() => null);

    const result = await registerPartner({
      name: body.name,
      phone: body.phone,
      email: body.email,
      payoutMethod: body.payoutMethod,
      payoutDetails: body.payoutDetails,
      tenantId: tenant?.id || null,
      adminInvite: true,
    });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    /* An admin-created partner is trusted: activate immediately. */
    let account = result.account;

    if (account.status !== "active") {
      const approved = await approvePartnerAccount(account.id, auth.user);

      if (approved.ok) account = approved.account;
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_created,
      user: auth.user,
      targetType: "partner",
      targetId: account.id,
      targetLabel: account.name || account.phone,
      summary: `Created partner ${account.name || account.phone}${
          tenant?.id ? " (linked to their store)" : ""
        }`,
      detail: {
        phone: account.phone,
        referralCode: account.referralCode,
        linkedTenantId: tenant?.id || null,
        existingAccount: Boolean(result.existing),
        promoted: Boolean(result.promoted),
      },
    });

    return json(
      { success: true, account, linkedTenantId: tenant?.id || null },
      201,
    );
  }
}

export async function partnersPut(context) {
  const { body, auth, action } = context;

  /* =====================================================
     PARTNER LIFECYCLE
  ===================================================== */

  if (action === "approve-partner") {
    const { accountId } = body;

    if (!accountId) {
      return json({ error: "accountId is required." }, 400);
    }

    const result = await approvePartnerAccount(accountId, auth.user);

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_approved,
      user: auth.user,
      targetType: "partner",
      targetId: result.account.id,
      targetLabel: result.account.name || result.account.phone,
      summary: `Approved partner ${result.account.name || result.account.phone}`,
      detail: { referralCode: result.account.referralCode },
    });

    return json({ success: true, account: result.account });
  }

  if (action === "reject-partner") {
    const { accountId, reason } = body;

    if (!accountId) {
      return json({ error: "accountId is required." }, 400);
    }

    const result = await rejectPartnerAccount(accountId, reason);

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_rejected,
      user: auth.user,
      targetType: "partner",
      targetId: result.account.id,
      targetLabel: result.account.name || result.account.phone,
      summary: `Rejected partner ${result.account.name || result.account.phone}`,
      detail: { reason: reason || null },
    });

    return json({ success: true, account: result.account });
  }

  if (action === "update-partner-status") {
    const { accountId, status, reason } = body;

    if (!accountId || !status) {
      return json({ error: "accountId and status are required." }, 400);
    }

    const before = await getPartnerAccountById(accountId);

    const result = await setPartnerAccountStatus(accountId, status, reason);

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_status,
      user: auth.user,
      targetType: "partner",
      targetId: result.account.id,
      targetLabel: result.account.name || result.account.phone,
      summary: `Partner status ${before?.status || "?"} → ${status}`,
      detail: {
        from: before?.status || null,
        to: status,
        reason: reason || null,
      },
    });

    return json({ success: true, account: result.account });
  }

  /* =====================================================
     COMMISSION SETTINGS
  ===================================================== */

  if (action === "update-partner-commission-settings") {
    const settings = await updatePartnerSettings(
      body.settings || body,
      auth.user.userId || auth.user.id,
    );

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_settings_update,
      user: auth.user,
      targetType: "partner_settings",
      targetId: "default",
      summary: "Updated commission settings",
      detail: { settings },
    });

    return json({ success: true, settings });
  }

  /* =====================================================
     COMMISSION REVERSAL
  ===================================================== */

  if (action === "reverse-partner-commissions") {
    const { sourceType, sourceRequestId, reason } = body;

    if (!sourceType || !sourceRequestId) {
      return json(
        { error: "sourceType and sourceRequestId are required." },
        400,
      );
    }

    const result = await reverseCommissionsForPayment({
      sourceType,
      sourceRequestId,
      admin: auth.user,
      reason,
    });

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.commission_reverse,
      user: auth.user,
      targetType: "commission",
      targetId: sourceRequestId,
      summary: `Reversed ${result.reversed?.length || 0} commission(s) for ${sourceType}`,
      detail: {
        sourceType,
        sourceRequestId,
        reason,
        reversed: result.reversed,
      },
    });

    return json({ success: true, reversed: result.reversed });
  }

  /* =====================================================
     PAYOUT BATCH + STATUS
  ===================================================== */

  if (action === "create-partner-payout-batch") {
    const result = await createPayoutBatch({
      periodMonth: body.periodMonth,
      createdBy: auth.user.userId || auth.user.id,
    });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_payout_batch,
      user: auth.user,
      targetType: "payout",
      targetId: result.periodMonth,
      summary: `Generated ${result.payouts.length} payout(s) for ${result.periodMonth}`,
      detail: {
        periodMonth: result.periodMonth,
        count: result.payouts.length,
        total: result.payouts.reduce(
          (sum, p) => sum + Number(p.amount || 0),
          0,
        ),
      },
    });

    return json({ success: true, ...result });
  }

  if (action === "approve-partner-payout") {
    const { payoutId } = body;

    if (!payoutId) {
      return json({ error: "payoutId is required." }, 400);
    }

    const result = await approvePayout(payoutId, auth.user);

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_payout_approve,
      user: auth.user,
      targetType: "payout",
      targetId: payoutId,
      summary: `Approved payout of ${result.payout.amount}`,
      detail: { payoutId, amount: result.payout.amount },
    });

    return json({ success: true, payout: result.payout });
  }

  if (action === "mark-partner-payout-paid") {
    const { payoutId, reference, note } = body;

    if (!payoutId) {
      return json({ error: "payoutId is required." }, 400);
    }

    const result = await markPayoutPaid(payoutId, { reference, note });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_payout_paid,
      user: auth.user,
      targetType: "payout",
      targetId: payoutId,
      summary: `Marked payout paid (${result.payout.amount})`,
      detail: {
        payoutId,
        amount: result.payout.amount,
        reference: reference || null,
      },
    });

    return json({ success: true, payout: result.payout });
  }

  if (action === "reject-partner-payout") {
    const { payoutId, reason } = body;

    if (!payoutId) {
      return json({ error: "payoutId is required." }, 400);
    }

    const result = await rejectPayout(payoutId, reason);

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.partner_payout_reject,
      user: auth.user,
      targetType: "payout",
      targetId: payoutId,
      summary: `Rejected payout of ${result.payout.amount}`,
      detail: { payoutId, reason: reason || null },
    });

    return json({ success: true, payout: result.payout });
  }
}
