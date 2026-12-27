import { amountDueSql, creditLeftSql, groupDueSql, overdrawnSql, runFundedSql, runLeftSql, runUsedSql } from "@/lib/growth/membership-balance";
import { gstinStateCode, isValidGstin, normalizeGstin } from "@/lib/orders/gst/gstin";
import { getDb } from "@/lib/core/mongodb";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule, requireAuth } from "@/api/_lib/auth";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import {
  getCouponForRedeemerCustomer,
  listCouponsBySharer,
} from "@/lib/growth/coupons";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/business/customers/:id - profile with orders, wallet
 * ledger, membership history and coupon state.
 *
 * Coupon state is included so the dialog can show whether a code has
 * already been applied before offering to enter one, and how much wallet
 * credit the customer has earned by referring others. It is fetched in its
 * own try/catch: the customer profile is the point of this endpoint, and a
 * coupon problem should not be what stops a tenant reading a customer's
 * order history.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await params;

    /*
     * Membership dates are stored as ISO text, so a lexicographic
     * comparison is a correct timestamp comparison - same convention
     * expireStaleMemberships() uses in lib/growth/membership.js. A membership
     * can still read status = 'active' after its expiry passes (the
     * sweep only runs on membership reads), so both the header badge
     * and the per-membership status are checked against this.
     */
    const now = new Date().toISOString();

    const { rows: customerRows } = await db.query(
      `
        SELECT
          c.id, c.phone, c.name, c.email, c.source, c."walletBalance", c."outstandingAmount",
          c.points, c."lifetimeSpend", c."isActive", c."createdAt", c."lastSeenAt", c.gstin, c."legalName",
          mp.name AS "membershipName",
          cm."expiresAt" AS "membershipExpiresAt"
        FROM customers c
        LEFT JOIN LATERAL (
          SELECT m."planId", m."expiresAt"
          FROM customer_memberships m
          WHERE m."customerId" = c.id
            AND m.status = 'active'
            AND (m."expiresAt" IS NULL OR m."expiresAt" > $3)
          ORDER BY m."createdAt" DESC
          LIMIT 1
        ) cm ON true
        LEFT JOIN membership_plans mp ON mp.id = cm."planId"
        WHERE c.id = $1 AND c."tenantId" = $2
        LIMIT 1
      `,
      [id, user.tenantId, now],
    );

    const customer = customerRows[0];

    if (!customer) return err("Customer not found", 404);

    /*
     * A staff user may open a customer that belongs to their assigned
     * record, but the profile's order history must not become a back door
     * into every other staff member's records. Owners/managers still see
     * the full history.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const [orders, wallet, memberships] = await Promise.all([
      db.query(
        `
          SELECT
            id, mode, total, subtotal, "deliveryFee", status,
            "paymentType", "paymentStatus", "paymentSource",
            "walletApplied", "paymentAmount", payments, "duesCollected", items, "createdAt",
            "scheduledAt", notes
          FROM orders
          WHERE "customerId" = $1
            AND "tenantId" = $2
            AND ($3::text IS NULL OR "assignedStaffId" = $3)
          ORDER BY "createdAt" DESC
          LIMIT 25
        `,
        [id, user.tenantId, staffScopeId],
      ),
      db.query(
        `
          SELECT type, amount, reason, "balanceAfter", "createdAt"
          FROM wallet_transactions
          WHERE "customerId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 25
        `,
        [id],
      ),
      db.query(
        `
          SELECT
            m.id, m."planId", m."groupId", m."sharedRunId",
            m.status, m."pricePaid", m."amountPaid", m."paymentType",
            m."startedAt", m."expiresAt",
            m."usesCount", m."discountReceived", m."discountSaved",
            m."walletUsed", m."totalSpend",
            ${creditLeftSql("m")} AS "remaining",
            ${overdrawnSql("m")} AS "overdrawn",
            ${amountDueSql("m")} AS "due",
            ${groupDueSql("m", "p.price")} AS "groupDue",
            ${runFundedSql("m")}::float8 AS "groupFunded",
            ${runUsedSql("m")} AS "groupUsed",
            ${runLeftSql("m")} AS "groupLeft",
            (
              SELECT jsonb_build_object(
                'id', u.id,
                'orderId', u."orderId",
                'type', u.type,
                'createdAt', u."createdAt",
                'discountAmount', u."discountAmount",
                'balanceDraw', u."balanceDraw",
                'totalAmount', u."totalAmount"
              )
              FROM membership_usages u
              WHERE u."membershipId" = m.id
              ORDER BY u."createdAt" DESC
              LIMIT 1
            ) AS "lastUsage",
            p.name AS "planName", p."discountPercent",
            p."maxUsesPerMembership", p."walletCredit", p.price AS "planPrice", p.benefits,
            ${groupDueSql("m", "p.price")} AS "topupAvailable",
            g.name AS "groupName",
            CASE
              WHEN m.status <> 'active' THEN m.status
              WHEN m."expiresAt" IS NOT NULL AND m."expiresAt" <= $2 THEN 'expired'
              ELSE m.status
            END AS "effectiveStatus"
          FROM customer_memberships m
          JOIN membership_plans p ON p.id = m."planId"
          LEFT JOIN membership_groups g ON g.id = m."groupId"
          WHERE m."customerId" = $1
          ORDER BY (m.status = 'active') DESC, m."createdAt" DESC
          LIMIT 25
        `,
        [id, now],
      ),
    ]);

    /* Both directions: who brought this customer in, and who they brought in.
       A customer can be both, and the dialog needs to distinguish them -
       "you received a coupon from X" and "you shared a coupon with Y" are
       different facts. */
    let sharedBy = null;

    let redeemer = [];

    try {
      [sharedBy, redeemer] = await Promise.all([
        getCouponForRedeemerCustomer(user.tenantId, id),
        listCouponsBySharer(user.tenantId, id, 20),
      ]);
    } catch (couponError) {
      console.error("Customer coupon lookup failed:", couponError);
    }

    /* Only money that actually landed counts as earned, same rule the
       storefront uses - a claimed reward is not an earned one. */
    const couponEarned = redeemer
      .filter((coupon) => coupon.sharerCreditedAt)
      .reduce((sum, coupon) => sum + Number(coupon.sharerRewardAmount || 0), 0);

    /* What moved the customer's outstanding, newest first. */
    const { rows: outstandingEntries } = await db.query(
      `
        SELECT id, "orderId", kind, amount, "balanceAfter", method, note, "createdAt"
        FROM customer_outstanding_entries
        WHERE "customerId" = $1 AND "tenantId" = $2
        ORDER BY "createdAt" DESC
        LIMIT 25
      `,
      [id, user.tenantId],
    );

    return json({
      customer,
      orders: orders.rows.map((order) => ({
        ...order,
        items: normalizeOrderItems(order.items),
      })),
      walletTransactions: wallet.rows,
      outstandingEntries,
      memberships: memberships.rows,
      sharedBy,
      redeemer,
      couponEarned,
    });
  } catch (e) {
    console.error("Customer detail error:", e);
    return err("Failed to load customer", 500);
  }
}

/**
 * PATCH /api/business/customers/:id - edit profile or toggle active.
 * Owner/manager always pass; staff need the "customers:edit" grant.
 *
 * Body: { name?, email?, phone?, isActive? }
 *
 * Phone is the customer's storefront login number (OTP is sent to it),
 * so a change here moves where they receive logins and offers.
 */
export async function PATCH(request, { params }) {
  const { user, error } = await requireModule(
    request,
    "customers",
    "customers",
    "edit",
  );

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await params;

    const body = await request.json();
    const invalid = refuseBody(privateBodies.customerRecord, body);
    if (invalid) return invalid;

    const setParts = [];

    const values = [];

    let index = 1;

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name) return err("Name cannot be empty", 400);

      setParts.push(`"name"=$${index++}`);
      values.push(name);
    }

    if (body.email !== undefined) {
      setParts.push(`"email"=$${index++}`);
      values.push(String(body.email || "").trim() || null);
    }

    if (body.phone !== undefined) {
      const phone = normalizePhone(body.phone);

      if (!phone) {
        return err("Enter a valid mobile number", 400);
      }

      /*
       * One account per phone per tenant - enforced by the
       * customers_tenant_phone_unique index, so check first to return
       * a readable message instead of a constraint violation.
       */
      const { rows: clash } = await db.query(
        `
          SELECT id FROM customers
          WHERE "tenantId" = $1 AND phone = ANY($2::text[]) AND id <> $3
          LIMIT 1
        `,
        [user.tenantId, phoneLookupValues(body.phone), id],
      );

      if (clash[0]) {
        return err("Another customer already uses this mobile number", 409);
      }

      setParts.push(`phone=$${index++}`);
      values.push(phone);
    }

    if (body.gstin !== undefined) {
      const gstin = normalizeGstin(body.gstin);

      if (gstin && !isValidGstin(gstin)) return err("This GSTIN is not valid", 400);

      setParts.push(`gstin=$${index++}`);
      values.push(gstin || null);
      setParts.push(`"stateCode"=$${index++}`);
      values.push(gstinStateCode(gstin) || null);
    }

    if (body.legalName !== undefined) {
      setParts.push(`"legalName"=$${index++}`);
      values.push(String(body.legalName || "").trim().slice(0, 120) || null);
    }

    if (body.isActive !== undefined) {
      setParts.push(`"isActive"=$${index++}`);
      values.push(Boolean(body.isActive));
    }

    if (!setParts.length) return err("Nothing to update", 400);

    setParts.push(`"lastSeenAt"=$${index++}`);
    values.push(new Date().toISOString());

    values.push(id, user.tenantId);

    const { rows } = await db.query(
      `
        UPDATE customers
        SET ${setParts.join(", ")}
        WHERE id = $${index++} AND "tenantId" = $${index}
        RETURNING id
      `,
      values,
    );

    if (!rows[0]) return err("Customer not found", 404);

    return json({ success: true });
  } catch (e) {
    console.error("Customer update error:", e);
    return err("Failed to update customer", 500);
  }
}

/**
 * DELETE /api/business/customers/:id - permanently remove a customer.
 * Needs the "customers:delete" grant.
 *
 * The customer's memberships, wallet history, coupons and outstanding
 * entries go with them (ON DELETE CASCADE). Orders are kept, but lose the
 * link to the customer. A customer who still owes money cannot be deleted,
 * because the due would vanish with them.
 */
export async function DELETE(request, { params }) {
  const { user, error } = await requireModule(
    request,
    "customers",
    "customers",
    "delete",
  );

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await params;

    const { rows } = await db.query(
      `SELECT "outstandingAmount" FROM customers WHERE id = $1 AND "tenantId" = $2 LIMIT 1`,
      [id, user.tenantId],
    );

    if (!rows[0]) return err("Customer not found", 404);

    if (Number(rows[0].outstandingAmount) > 0) {
      return err("This customer still has an outstanding amount. Collect or clear it before deleting.", 409);
    }

    await db.query(`DELETE FROM customers WHERE id = $1 AND "tenantId" = $2`, [id, user.tenantId]);

    return json({ success: true });
  } catch (e) {
    console.error("Customer delete error:", e);
    return err("Failed to delete customer", 500);
  }
}
