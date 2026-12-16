import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { getLoyaltySettings, getTenantEnabledModules } from "@/lib/growth/wallet";
import { getHeldRedeemerBonus } from "@/lib/growth/coupons";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/customer/wallet
 *
 * Wallet summary + transaction ledger + recent top-up requests for the
 * logged-in storefront customer.
 *
 * The wallet is a feature the store pays for (customerWallet). When it is
 * not active the route answers `enabled: false` with empty data - the same
 * shape the membership route uses - so the storefront can render "This
 * store doesn't offer wallet" instead of a zero-balance UI that asks for
 * top-ups nobody can approve.
 */
export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    const modules = await getTenantEnabledModules(customer.tenantId);

    if (!modules.includes("customerWallet")) {
      return json({
        enabled: false,
        wallet: null,
        transactions: [],
        topupRequests: [],
      });
    }

    await ensureSchema();

    const db = getDb();

    const [summary, ledger, topups] = await Promise.all([
      db.query(
        `
          SELECT c."walletBalance", c.points, c."lifetimeSpend",
                 t.name AS "tierName"
          FROM customers c
          LEFT JOIN membership_tiers t ON t.id = c."membershipTierId"
          WHERE c.id = $1 AND c."tenantId" = $2
          LIMIT 1
        `,
        [customer.customerId, customer.tenantId],
      ),
      db.query(
        `
          SELECT id, type, amount, reason, "orderId", "balanceAfter", "createdAt"
          FROM wallet_transactions
          WHERE "customerId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 50
        `,
        [customer.customerId],
      ),
      db.query(
        `
          SELECT id, amount, status, note, "adminNote", "createdAt", "reviewedAt"
          FROM wallet_topup_requests
          WHERE "customerId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 10
        `,
        [customer.customerId],
      ),
    ]);

    const row = summary.rows[0];

    if (!row) {
      return err("Customer not found", 404);
    }

    const loyalty = await getLoyaltySettings(customer.tenantId);

    /*
     * The signup bonus this customer is still holding, if a coupon was applied
     * to them at all. Checkout and booking apply this automatically, so the storefront
     * has to be able to name it - a silent reduction on the total is not
     * something a customer should have to work out for themselves. Null when
     * there is no coupon, when the bonus was never granted, or after a
     * clawback cleared it.
     */
    const heldBonus = await getHeldRedeemerBonus(
      customer.tenantId,
      customer.customerId,
    );

    return json({
      wallet: {
        balance: Number(row.walletBalance || 0),
        points: Number(row.points || 0),
        lifetimeSpend: Number(row.lifetimeSpend || 0),
        tierName: row.tierName || null,
        pointsRate: loyalty.pointsRate,
        pointValue: loyalty.pointValue,
        redeemEnabled: loyalty.redeemEnabled,
        minRedeemPoints: loyalty.minRedeemPoints,
        maxRedeemPercent: loyalty.maxRedeemPercent,
        couponBonus: heldBonus
          ? { amount: heldBonus.amount, earnedAt: heldBonus.earnedAt }
          : null,
      },
      transactions: ledger.rows,
      topupRequests: topups.rows,
    });
  } catch (e) {
    console.error("Customer wallet error:", e);
    return err("Failed to load wallet", 500);
  }
}

/**
 * POST /api/customer/wallet
 *
 * Customer requests a wallet top-up. The business confirms after
 * collecting payment, which credits the wallet.
 *
 * Body: { amount: number, note?: string }
 */
export async function POST(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  const modules = await getTenantEnabledModules(customer.tenantId);

  if (!modules.includes("customerWallet")) {
    return err(
      "This store does not offer wallet top-ups.",
      403,
      "wallet_disabled",
    );
  }

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.customerWallet, body);
    if (invalid) return invalid;

    const amount = Number(body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return err("Enter a valid top-up amount", 400);
    }

    /*
     * Block duplicate spam: one pending request at a time.
     */
    const { rows: pending } = await db.query(
      `
        SELECT id
        FROM wallet_topup_requests
        WHERE "customerId" = $1 AND status = 'pending'
        LIMIT 1
      `,
      [customer.customerId],
    );

    if (pending.length) {
      return err("You already have a pending top-up request", 400);
    }

    const id = uuid();

    await db.query(
      `
        INSERT INTO wallet_topup_requests (
          id, "tenantId", "customerId", amount, note, status, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, 'pending', $6)
      `,
      [
        id,
        customer.tenantId,
        customer.customerId,
        amount,
        String(body.note || "").trim() || null,
        new Date().toISOString(),
      ],
    );

    return json({ success: true, requestId: id }, 201);
  } catch (e) {
    console.error("Top-up request error:", e);
    return err("Failed to submit top-up request", 500);
  }
}
