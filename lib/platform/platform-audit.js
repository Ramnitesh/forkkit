import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb.js";

/* =========================================================
   PLATFORM AUDIT LOG

   Append-only trail of every privileged platform action: price
   changes, feature availability toggles, tenant access suspension
   and restore, admin-granted features.

   This is the record of "who turned what off and when", which is
   exactly what you need when a business asks why their store
   vanished.

   Best-effort by design - same rule as lib/orders/order-events.js: a failed
   log must never fail the mutation that triggered it.
   ========================================================= */

export const PLATFORM_AUDIT_ACTIONS = {
  /* Tenant access */
  tenant_suspend: "tenant.suspend",
  tenant_restore: "tenant.restore",

  /* Tenant identity */
  tenant_business_type: "tenant.business_type",
  tenant_update: "tenant.update",

  /* User management */
  user_update: "user.update",

  /* Platform team & access */
  platform_team_create: "platform_team.create",
  platform_team_update: "platform_team.update",

  /* Follow-ups */
  followup_note_add: "followup.note.add",

  /* Feature catalog + pricing */
  feature_update: "feature.update",
  feature_availability: "feature.availability",

  /* Per-tenant feature control */
  feature_grant: "feature.grant",
  feature_revoke: "feature.revoke",

  /* Feature payment review */
  feature_payment_approved: "feature.payment.approved",
  feature_payment_rejected: "feature.payment.rejected",

  /* Partner program */
  partner_created: "partner.created",
  partner_approved: "partner.approved",
  partner_rejected: "partner.rejected",
  partner_status: "partner.status",
  partner_settings_update: "partner.settings.update",
  commission_reverse: "commission.reverse",
  partner_payout_batch: "partner.payout.batch",
  partner_payout_approve: "partner.payout.approve",
  partner_payout_paid: "partner.payout.paid",
  partner_payout_reject: "partner.payout.reject",

  /* Manual admin messaging */
  whatsapp_template_sent: "whatsapp.template.sent",

  /* Subscription control */
  subscription_change: "subscription.change",
  subscription_payment_approved: "subscription.payment.approved",
  subscription_payment_rejected: "subscription.payment.rejected",
};

/** Human labels for the audit log UI's filter dropdown. */
export const PLATFORM_AUDIT_ACTION_LABELS = {
  "tenant.suspend": "Tenant suspended",
  "tenant.restore": "Tenant restored",
  "tenant.business_type": "Business type changed",
  "tenant.update": "Tenant details updated",
  "user.update": "User updated",
  "platform_team.create": "Platform team member added",
  "platform_team.update": "Platform team member updated",
  "followup.note.add": "Follow-up note added",
  "feature.update": "Feature details updated",
  "feature.availability": "Feature availability changed",
  "feature.grant": "Feature granted to tenant",
  "feature.revoke": "Feature revoked from tenant",
  "feature.payment.approved": "Feature payment approved",
  "feature.payment.rejected": "Feature payment rejected",
  "whatsapp.template.sent": "WhatsApp template sent",
  "subscription.change": "Subscription changed",
  "subscription.payment.approved": "Subscription payment approved",
  "subscription.payment.rejected": "Subscription payment rejected",
  "partner.created": "Partner account created",
  "partner.approved": "Partner approved",
  "partner.rejected": "Partner rejected",
  "partner.status": "Partner status changed",
  "partner.settings.update": "Commission settings updated",
  "commission.reverse": "Commissions reversed",
  "partner.payout.batch": "Payout batch generated",
  "partner.payout.approve": "Payout approved",
  "partner.payout.paid": "Payout marked paid",
  "partner.payout.reject": "Payout rejected",
};

/**
 * Record one privileged platform action.
 *
 * @param {object} input
 * @param {string} input.action    - one of PLATFORM_AUDIT_ACTIONS.
 * @param {object} [input.user]    - the platform admin token payload.
 * @param {string} [input.targetType] - 'tenant' | 'feature'
 * @param {string} [input.targetId]
 * @param {string} [input.targetLabel] - name shown in the log.
 * @param {string} [input.summary]  - one-line human description.
 * @param {object} [input.detail]   - before/after snapshot (jsonb).
 *
 * Never throws - failures are logged and swallowed.
 */
export async function logPlatformAction({
  action,
  user = null,
  targetType = null,
  targetId = null,
  targetLabel = null,
  summary = "",
  detail = null,
}) {
  if (!action) return;

  try {
    await ensureSchema();

    const db = getDb();

    await db.query(
      `
        INSERT INTO platform_audit_log (
          id,
          "actorId",
          "actorName",
          action,
          "targetType",
          "targetId",
          "targetLabel",
          detail,
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        uuid(),
        user?.userId || user?.id || null,
        user?.name ? String(user.name).trim() : null,
        String(action),
        targetType,
        targetId,
        targetLabel ? String(targetLabel) : null,
        detail && typeof detail === "object" ? JSON.stringify(detail) : null,
        new Date().toISOString(),
      ],
    );
  } catch (error) {
    console.error("Platform audit logging failed:", error);
  }
}

/**
 * Paginated audit log, newest first. Optional action / targetType /
 * targetId filters power the /platform/audit-log filters.
 */
export async function getPlatformAuditLog({
  action = null,
  targetType = null,
  targetId = null,
  limit = 50,
  offset = 0,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const conditions = [];
  const values = [];

  let index = 1;

  if (action) {
    conditions.push(`action = $${index}`);
    values.push(action);
    index++;
  }

  if (targetType) {
    conditions.push(`"targetType" = $${index}`);
    values.push(targetType);
    index++;
  }

  if (targetId) {
    conditions.push(`"targetId" = $${index}`);
    values.push(targetId);
    index++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const { rows: entries } = await db.query(
    `
      SELECT
        id, "actorId", "actorName", action,
        "targetType", "targetId", "targetLabel",
        detail, "createdAt"
      FROM platform_audit_log
      ${where}
      ORDER BY "createdAt" DESC, id DESC
      LIMIT $${index} OFFSET $${index + 1}
    `,
    [...values, safeLimit, safeOffset],
  );

  const {
    rows: [countRow],
  } = await db.query(
    `
      SELECT COUNT(*)::integer AS count
      FROM platform_audit_log
      ${where}
    `,
    values,
  );

  return {
    entries: entries || [],
    total: Number(countRow?.count || 0),
    limit: safeLimit,
    offset: safeOffset,
  };
}
