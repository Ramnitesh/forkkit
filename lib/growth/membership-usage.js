/*
 * Spending a membership: drawing credit, recording a use and reversing it.
 */
import { v4 as uuid } from "uuid";
import { getDb } from "../core/mongodb";
import { creditLeft } from "./membership-balance.js";
import { getMembershipAllowance } from "./membership-discount";
import { balanceAroundDraw, restoreLaterBalances } from "./membership-usage-balance.js";

/**
 * Draw up to `amount` of the run's allowance.
 *
 * The update is conditioned on the headroom in the same statement, so
 * two orders completing at once cannot both spend the same rupee:
 *
 *   UPDATE ... SET "discountReceived" = "discountReceived" + x
 *   WHERE id = $1 AND ("amountPaid" - "discountReceived") >= x
 *
 * Returns { ok, drawn, remaining } - drawn is 0 when the run has no
 * headroom left, which is a normal outcome, not an error.
 *
 * `client` runs the draw on a caller's transaction. The UPDATE's own
 * guard makes concurrent draws safe, but it says nothing about the
 * surrounding work: a draw committed on the pool while the order write it
 * belongs to rolls back spends real credit against a bill nobody paid.
 */
export async function drawMembershipCredit({
  membershipId,
  amount,
  allowOverdraft = false,
  client,
}) {
  const wanted = Math.max(0, Number(amount || 0));

  if (!membershipId || wanted <= 0) {
    return { ok: true, drawn: 0, remaining: 0 };
  }

  const db = client || getDb();

  const { rows } = await db.query(
    `
      UPDATE customer_memberships
      SET "discountReceived" = "discountReceived" + $2
      WHERE id = $1
        AND (($3::boolean AND "groupId" IS NULL) OR ROUND(("amountPaid" - "discountReceived")::numeric, 2) >= ROUND($2::numeric, 2))
      RETURNING
        "amountPaid",
        "discountReceived"
    `,
    [membershipId, wanted, Boolean(allowOverdraft)],
  );

  if (!rows[0]) {
    // No headroom. Report what is actually left so the caller can log
    // the shortfall rather than silently recording a full draw.
    return {
      ok: true,
      drawn: 0,
      remaining: await getMembershipAllowance(membershipId, db),
    };
  }

  return {
    ok: true,
    drawn: wanted,
    remaining: creditLeft(rows[0]),
  };
}

/**
 * Settle a membership against a completed order: append the usage
 * ledger row, draw the credit that paid the bill, and roll the numbers
 * onto the membership run.
 *
 * The draw is capped at the amount actually payable on the order
 * (totalAmount, which callers pass as the post-discount bill) and at
 * the run's remaining allowance. The DISCOUNT is recorded in full even
 * when the draw is clamped short - the discount was already granted on
 * the printed bill, so clamping its record would understate the
 * benefit the member received.
 *
 * payload: { membershipId, customerId, planId, orderId, type,
 *            itemsUsed, discountAmount, walletUsed, totalAmount,
 *            drawCap }
 *
 * `client` runs the whole settlement on a caller's transaction, so the
 * credit draw, the usage row and the run's counters commit or roll back
 * together with whatever else the caller is writing. Left off, it uses the
 * pool - correct for the completion path, which is its own statement, but
 * it makes this unsafe to call mid-transaction.
 *
 * Returns { usageId, balanceDraw } or null when there is nothing at
 * all to record.
 */
export async function recordMembershipUsage({
  tenantId,
  membershipId,
  customerId,
  planId,
  orderId,
  type = "order",
  itemsUsed = [],
  discountAmount = 0,
  walletUsed = 0,
  totalAmount = 0,
  drawCap,
  allowOverdraft = false,
  client,
}) {
  const db = client || getDb();

  const discount = Math.max(0, Number(discountAmount || 0));

  const wallet = Math.max(0, Number(walletUsed || 0));

  const total = Math.max(0, Number(totalAmount || 0));

  /*
   * Ceiling on the credit draw, independent of the bill.
   *
   * `totalAmount` drives the run's lifetime counters and must stay the
   * whole bill, but the draw must not exceed what is still OUTSTANDING -
   * a bill part-settled from the general wallet would otherwise have its
   * credit drawn twice over. Defaults to the bill, which is what the
   * completion path wants.
   */
  const cap = Math.max(0, Number(drawCap ?? total));

  /*
   * The membership must exist - without a run there is no allowance to
   * draw from and no counters to roll onto.
   */
  const { rows: membershipRows } = await db.query(
    `
      SELECT "amountPaid", "discountReceived"
      FROM customer_memberships
      WHERE id = $1
      LIMIT 1
    `,
    [membershipId],
  );

  const membership = membershipRows[0];

  if (!membership) {
    return null;
  }

  /*
   * Deferred-deduction clamp - settlement happens at completion, after
   * other completed orders may already have drawn this run down. The
   * draw is capped at the remaining allowance (amountPaid −
   * discountReceived) so the balance never goes negative, and at the
   * bill itself so credit is never taken for more than was owed.
   */
  const available = creditLeft(membership);

  const { drawn: balanceDraw } = await drawMembershipCredit({
    membershipId,
    /* An overdraft draw takes the whole cap; the shortfall shows as "overdrawn". */
    amount: allowOverdraft ? cap : Math.min(cap, available),
    allowOverdraft,
    client: db,
  });

  /*
   * Nothing to record only when the run gained neither credit nor
   * benefit. A short draw (allowance exhausted) with a real discount
   * still gets a usage row, so the member's benefit and per-item limits
   * stay accurate.
   */
  if (balanceDraw <= 0 && discount <= 0) {
    return null;
  }

  const now = new Date().toISOString();

  const usageId = uuid();

  /* The credit before and after, kept on the row so the history never has to be guessed. */
  const { balanceBefore, balanceAfter } = await balanceAroundDraw(db, membershipId, balanceDraw);

  await db.query(
    `
      INSERT INTO membership_usages (
        id,
        "tenantId",
        "membershipId",
        "customerId",
        "planId",
        "orderId",
        type,
        "itemsUsed",
        "discountAmount",
        "balanceDraw",
        "walletUsed",
        "amountPaid",
        "totalAmount",
        "createdAt",
        "balanceBefore",
        "balanceAfter"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, 0, $12, $13, $14, $15)
    `,
    [
      usageId,
      tenantId,
      membershipId,
      customerId,
      planId,
      orderId || null,
      type === "booking" ? "booking" : "order",
      JSON.stringify(Array.isArray(itemsUsed) ? itemsUsed : []),
      discount,
      balanceDraw,
      wallet,
      total,
      now,
      balanceBefore,
      balanceAfter,
    ],
  );

  /* Per-item counters for maxUsesPerItem. */
  const itemCounts = {};

  for (const item of Array.isArray(itemsUsed) ? itemsUsed : []) {
    const key = String(item.productId || item.id || "");
    const qty = Math.max(1, Math.floor(Number(item.qty || 1)));

    if (key) {
      itemCounts[key] = (itemCounts[key] || 0) + qty;
    }
  }

  /*
   * Merge the item counters into the run's map in JS - jsonb ||
   * replaces keys instead of adding, so counts must be summed here.
   */
  const { rows: currentRows } = await db.query(
    `
      SELECT "itemUses"
      FROM customer_memberships
      WHERE id = $1
      LIMIT 1
    `,
    [membershipId],
  );

  const existingUses =
    currentRows[0] && typeof currentRows[0].itemUses === "object"
      ? currentRows[0].itemUses
      : {};

  const mergedUses = { ...existingUses };

  for (const [key, qty] of Object.entries(itemCounts)) {
    mergedUses[key] = (Number(mergedUses[key]) || 0) + qty;
  }

  /*
   * discountReceived was already advanced by drawMembershipCredit, so
   * it is deliberately absent here - adding it again would double-spend
   * the allowance. This statement owns the benefit and the counters.
   */
  await db.query(
    `
      UPDATE customer_memberships
      SET
        "usesCount" = "usesCount" + 1,
        "discountSaved" = "discountSaved" + $2,
        "walletUsed" = "walletUsed" + $3,
        "totalSpend" = "totalSpend" + $4,
        "itemUses" = $5::jsonb
      WHERE id = $1
    `,
    [
      membershipId,
      discount,
      wallet,
      total,
      JSON.stringify(mergedUses),
    ],
  );

  return { usageId, balanceDraw };
}

/**
 * Roll back a usage row when a completed order is reopened or
 * cancelled, so the customer keeps neither a spent use nor inflated
 * spend numbers.
 *
 * The credit drawn at completion is returned to the run's allowance
 * here. The MONEY itself is not moved: the order's own refund path
 * returns it to the pot it came from (general wallet vs membership
 * allowance), and this function only unwinds the membership's books.
 */
export async function reverseMembershipUsage(tenantId, orderId) {
  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        u.id,
        u."membershipId",
        u."discountAmount",
        u."balanceDraw",
        u."walletUsed",
        u."totalAmount",
        u."itemsUsed",
        u."createdAt"
      FROM membership_usages u
      WHERE u."tenantId" = $1
        AND u."orderId" = $2
    `,
    [tenantId, orderId],
  );

  for (const usage of rows) {
    const itemCounts = {};

    for (const item of Array.isArray(usage.itemsUsed) ? usage.itemsUsed : []) {
      const key = String(item.productId || item.id || "");
      const qty = Math.max(1, Math.floor(Number(item.qty || 1)));

      if (key) {
        itemCounts[key] = (itemCounts[key] || 0) + qty;
      }
    }

    /*
     * Subtract the usage's item counts from the run's map in JS so the
     * per-item limit is restored exactly.
     */
    const { rows: currentRows } = await db.query(
      `
        SELECT "itemUses"
        FROM customer_memberships
        WHERE id = $1
        LIMIT 1
      `,
      [usage.membershipId],
    );

    const existingUses =
      currentRows[0] && typeof currentRows[0].itemUses === "object"
        ? currentRows[0].itemUses
        : {};

    const mergedUses = { ...existingUses };

    for (const [key, qty] of Object.entries(itemCounts)) {
      const remaining = (Number(mergedUses[key]) || 0) - qty;

      if (remaining > 0) {
        mergedUses[key] = remaining;
      } else {
        delete mergedUses[key];
      }
    }

    await db.query(
      `
        UPDATE customer_memberships
        SET
          "usesCount" = GREATEST(0, "usesCount" - 1),
          "discountReceived" = GREATEST(0, "discountReceived" - $2),
          "discountSaved" = GREATEST(0, "discountSaved" - $3),
          "walletUsed" = GREATEST(0, "walletUsed" - $4),
          "totalSpend" = GREATEST(0, "totalSpend" - $5),
          "itemUses" = $6::jsonb
        WHERE id = $1
      `,
      [
        usage.membershipId,
        Number(usage.balanceDraw || 0),
        Number(usage.discountAmount || 0),
        Number(usage.walletUsed || 0),
        Number(usage.totalAmount || 0),
        JSON.stringify(mergedUses),
      ],
    );

    await db.query(`DELETE FROM membership_usages WHERE id = $1`, [usage.id]);
    await restoreLaterBalances(db, {
      membershipId: usage.membershipId,
      createdAt: usage.createdAt,
      drawn: usage.balanceDraw,
    });
  }

  return rows.length;
}
