import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { tenantHasWallet, getLoyaltySettings } from "@/lib/growth/wallet";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/business/wallet
 *
 * Wallet dashboard payload: customers with balances, pending top-up
 * requests, loyalty settings and whether the module is enabled.
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "customerWallet", "wallet", "read");

  if (error) return error;

  try {
    const db = getDb();

    const hasWallet = await tenantHasWallet(user.tenantId);

    const [customers, topups, loyalty] = await Promise.all([
      db.query(
        `
          SELECT c.id, c.phone, c.name, c.email, c."walletBalance",
                 c.points, c."lifetimeSpend", c."membershipTierId",
                 c."createdAt", t.name AS "tierName"
          FROM customers c
          LEFT JOIN membership_tiers t ON t.id = c."membershipTierId"
          WHERE c."tenantId" = $1
          ORDER BY c."createdAt" DESC
          LIMIT 200
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT r.id, r.amount, r.note, r.status, r."adminNote",
                 r."createdAt", r."reviewedAt",
                 c.name AS "customerName", c.phone AS "customerPhone"
          FROM wallet_topup_requests r
          JOIN customers c ON c.id = r."customerId"
          WHERE r."tenantId" = $1
          ORDER BY
            (r.status = 'pending') DESC,
            r."createdAt" DESC
          LIMIT 100
        `,
        [user.tenantId],
      ),
      getLoyaltySettings(user.tenantId),
    ]);

    return json({
      hasWallet,
      customers: customers.rows,
      topupRequests: topups.rows,
      loyalty,
    });
  } catch (e) {
    console.error("Business wallet error:", e);
    return err("Failed to load wallet data", 500);
  }
}

/**
 * PATCH /api/business/wallet - save loyalty settings.
 *
 * Body: { pointsRate, pointValue }
 */
export async function PATCH(request) {
  const { user, error } = await requireModule(request, "customerWallet", "wallet", "edit");

  if (error) return error;

  try {
    const hasWallet = await tenantHasWallet(user.tenantId);

    if (!hasWallet) {
      return err("Upgrade your plan to use the customer wallet", 403);
    }

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.walletSettings, body);
    if (invalid) return invalid;

    const pointsRate = Math.max(0, Math.floor(Number(body.pointsRate || 0)));

    const pointValue = Number(body.pointValue);

    if (!Number.isFinite(pointValue) || pointValue < 0) {
      return err("Invalid point value", 400);
    }

    await db.query(
      `
        UPDATE tenants
        SET "pointsRate" = $1, "pointValue" = $2
        WHERE id = $3
      `,
      [pointsRate, pointValue, user.tenantId],
    );

    return json({ success: true, loyalty: { pointsRate, pointValue } });
  } catch (e) {
    console.error("Loyalty settings error:", e);
    return err("Failed to save loyalty settings", 500);
  }
}
