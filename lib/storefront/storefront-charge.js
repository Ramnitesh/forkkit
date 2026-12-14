/*
 * What a storefront order or booking takes from a customer, saved together with
 * the order itself: if anything fails, nothing is charged and nothing is saved.
 * Used by POST /api/checkout and POST /api/booking.
 */
import { withTransaction } from "../core/transaction.mjs";
import { adjustCustomerPoints, applyWalletTransaction } from "../growth/wallet.js";
import { applyRedeemerBonusToOrder } from "../growth/coupons.js";

/* Thrown to roll back a refused order; the message is for the customer. */
class OrderRefused extends Error {
  constructor(message, status = 400, code = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/*
 * `record` writes the order (and booking) using the client it is given.
 * `guard`, if given, runs first in the same transaction and refuses the order
 * by returning { ok: false, error, status }.
 * Returns { ok, walletBalanceAfter } or, when a debit or the stock is refused,
 * { ok, error, status, code }.
 */
export async function chargeAndRecord(db, charge, record, guard) {
  try {
    const walletBalanceAfter = await withTransaction(db, async (client) => {
      if (guard) {
        const allowed = await guard(client);
        if (!allowed.ok) throw new OrderRefused(allowed.error, allowed.status);
      }
      const balance = await takeCharge(client, charge);
      await record(client);
      return balance;
    });
    return { ok: true, walletBalanceAfter };
  } catch (error) {
    if (error instanceof OrderRefused) {
      return { ok: false, error: error.message, status: error.status, code: error.code };
    }
    throw error;
  }
}

async function takeCharge(
  client,
  { tenantId, customerId, orderId, reason, points = 0, wallet = 0, couponId = null, couponAmount = 0 },
) {
  if (points > 0) {
    const result = await adjustCustomerPoints(tenantId, customerId, -points, client);
    if (!result.ok) throw new OrderRefused(result.error || "Unable to redeem points");
  }

  let balance = null;
  if (wallet > 0) {
    const result = await applyWalletTransaction({
      tenantId,
      customerId,
      type: "debit",
      amount: wallet,
      reason,
      orderId,
      db: client,
    });
    if (!result.ok) throw new OrderRefused(result.error || "Wallet payment failed");
    balance = result.balance;
  }

  if (couponId && couponAmount > 0) {
    await countCouponBonus(client, { tenantId, couponId, amount: couponAmount });
  }

  return balance;
}

/*
 * Takes tracked stock for an order, inside its transaction, and records on the
 * order what was taken so cancelling can return it. `lines` are
 * [productId, quantity] pairs for products that have a stock count. The guard
 * in the UPDATE decides between two orders for the last item; updating in id
 * order stops two multi-item orders from deadlocking.
 */
export async function takeStock(client, tenantId, orderId, lines) {
  const taken = {};

  for (const [productId, quantity] of [...lines].sort(([a], [b]) => a.localeCompare(b))) {
    const { rowCount } = await client.query(
      `
        UPDATE products
        SET "stockQty" = "stockQty" - $3
        WHERE id = $1
          AND "tenantId" = $2
          AND "stockQty" >= $3
      `,
      [productId, tenantId, quantity],
    );
    if (rowCount) {
      taken[productId] = quantity;
      continue;
    }

    const { rows } = await client.query(
      `SELECT name, "stockQty" FROM products WHERE id = $1 AND "tenantId" = $2`,
      [productId, tenantId],
    );
    /* Stock tracking switched off since the order was checked: nothing to take. */
    if (!rows[0] || rows[0].stockQty === null) continue;

    throw new OrderRefused(outOfStockMessage(rows[0]), 409, "out_of_stock");
  }

  if (!Object.keys(taken).length) return;

  await client.query(
    `
      UPDATE orders
      SET "productStockDeducted" = true, "productStockDeductions" = $3::jsonb
      WHERE id = $1 AND "tenantId" = $2
    `,
    [orderId, tenantId, JSON.stringify(taken)],
  );
}

export function outOfStockMessage({ name, stockQty }) {
  return `"${name}" is out of stock (only ${Math.max(0, Number(stockQty))} left). Please update your cart.`;
}

/*
 * Bookkeeping only, so its failure must not lose the order. The savepoint keeps
 * a failed statement from aborting the rest of the transaction.
 */
async function countCouponBonus(client, bonus) {
  await client.query("SAVEPOINT coupon_bonus");
  const counted = await applyRedeemerBonusToOrder({ ...bonus, db: client });
  await client.query(counted ? "RELEASE SAVEPOINT coupon_bonus" : "ROLLBACK TO SAVEPOINT coupon_bonus");
}
