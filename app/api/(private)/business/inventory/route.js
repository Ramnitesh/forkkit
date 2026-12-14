import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { tenantHasInventory, applyStockMovement } from "@/lib/orders/inventory";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const UNITS = ["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"];

/** Expiry window (days) used for the "expiring soon" badge. */
const EXPIRY_SOON_DAYS = 7;

function daysUntil(dateText) {
  if (!dateText) return null;

  const when = new Date(dateText);

  if (Number.isNaN(when.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.floor((when.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

/**
 * GET /api/business/inventory - items + alert counts.
 *
 * Growth-plan module: non-subscribed tenants get an empty
 * hasInventory=false payload (same shape as the resources route).
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "inventory", "inventory", "read");

  if (error) return error;

  try {
    const db = getDb();

    const hasInventory = await tenantHasInventory(user.tenantId);

    if (!hasInventory) {
      return json({ hasInventory: false, items: [], alerts: null });
    }

    /*
     * Outlet context switch: ?outletId= scopes to one branch; shared
     * items (outletId NULL) are always included. Omitted = all.
     */
    const { searchParams } = new URL(request.url);

    const outletId = searchParams.get("outletId");

    const [itemRows, productRows] = await Promise.all([
      db.query(
        `
          SELECT
            id,
            "productId",
            "outletId",
            name,
            sku,
            unit,
            "stockQty",
            "lowStockThreshold",
            "expiryDate",
            "isActive",
            "createdAt"
          FROM inventory_items
          WHERE "tenantId" = $1
            AND ($2::text IS NULL OR "outletId" = $2::text OR "outletId" IS NULL)
          ORDER BY name
        `,
        [user.tenantId, outletId || null],
      ),
      db.query(
        `
          SELECT id, name
          FROM products
          WHERE "tenantId" = $1
          ORDER BY name
        `,
        [user.tenantId],
      ),
    ]);

    const items = itemRows.rows.map((item) => {
      const stockQty = Number(item.stockQty || 0);

      const lowStockThreshold = Number(item.lowStockThreshold || 0);

      const daysLeft = daysUntil(item.expiryDate);

      let status = "ok";

      if (daysLeft !== null && daysLeft < 0) {
        status = "expired";
      } else if (stockQty <= 0) {
        status = "out";
      } else if (
        lowStockThreshold > 0 &&
        stockQty <= lowStockThreshold
      ) {
        status = "low";
      }

      return {
        ...item,
        stockQty,
        lowStockThreshold,
        daysToExpiry: daysLeft,
        status,
      };
    });

    const alerts = {
      low: items.filter(
        (item) =>
          item.status === "low" ||
          item.status === "out" ||
          item.status === "expired",
      ).length,
      expiringSoon: items.filter(
        (item) =>
          item.daysToExpiry !== null &&
          item.daysToExpiry >= 0 &&
          item.daysToExpiry <= EXPIRY_SOON_DAYS,
      ).length,
    };

    return json({
      hasInventory: true,
      items,
      products: productRows.rows,
      alerts,
    });
  } catch (e) {
    console.error("Inventory list error:", e);
    return err("Failed to load inventory", 500);
  }
}

/**
 * POST /api/business/inventory - create an item.
 *
 * Body: { name, productId?, sku?, unit?, stockQty?, lowStockThreshold?, expiryDate? }
 * A non-zero opening stockQty is recorded as a 'purchase' movement.
 */
export async function POST(request) {
  const { user, error } = await requireModule(request, "inventory", "inventory", "create");

  if (error) return error;

  try {
    const db = getDb();

    const hasInventory = await tenantHasInventory(user.tenantId);

    if (!hasInventory) {
      return err("Upgrade your plan to use inventory", 403);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.inventory, body);
    if (invalid) return invalid;

    const name = String(body.name || "").trim();

    if (!name) {
      return err("Item name is required", 400);
    }

    const productId =
      typeof body.productId === "string" && body.productId.trim()
        ? body.productId.trim()
        : null;

    if (productId) {
      const { rows: owned } = await db.query(
        `
          SELECT 1 FROM products
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [productId, user.tenantId],
      );

      if (!owned.length) {
        return err("Linked product not found", 400);
      }
    }

    const unit = String(body.unit || "pcs")
      .trim()
      .toLowerCase();

    if (!UNITS.includes(unit)) {
      return err("Invalid unit", 400);
    }

    const openingQty = Math.max(0, Number(body.stockQty || 0) || 0);

    const lowStockThreshold = Math.max(
      0,
      Number(body.lowStockThreshold || 0) || 0,
    );

    const expiryDate =
      typeof body.expiryDate === "string" && body.expiryDate.trim()
        ? body.expiryDate.trim()
        : null;

    const id = uuid();

    /*
     * Insert at zero and record opening stock as a 'purchase'
     * movement - applyStockMovement is the single writer of stockQty.
     */
    await db.query(
      `
        INSERT INTO inventory_items (
          id,
          "tenantId",
          "productId",
          name,
          sku,
          unit,
          "stockQty",
          "lowStockThreshold",
          "expiryDate",
          "isActive",
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8, true, $9)
      `,
      [
        id,
        user.tenantId,
        productId,
        name,
        String(body.sku || "").trim() || null,
        unit,
        lowStockThreshold,
        expiryDate,
        new Date().toISOString(),
      ],
    );

    if (openingQty > 0) {
      await applyStockMovement({
        tenantId: user.tenantId,
        itemId: id,
        type: "purchase",
        qty: openingQty,
        note: "Opening stock",
        createdBy: user.userId || null,
      });
    }

    return json(
      {
        success: true,
        item: { id, name, productId, unit, stockQty: openingQty, lowStockThreshold, expiryDate },
      },
      201,
    );
  } catch (e) {
    console.error("Inventory create error:", e);
    return err("Failed to create item", 500);
  }
}
