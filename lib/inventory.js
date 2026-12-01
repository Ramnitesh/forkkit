import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb";
import { normalizeOrderItems } from "./order-items";
import { getTenantEnabledModules } from "./wallet";

/* =========================================================
   PLAN GATE
========================================================= */

export async function tenantHasInventory(tenantId) {
  const modules = await getTenantEnabledModules(tenantId);

  return modules.includes("inventory");
}

/* =========================================================
   STOCK ADJUSTMENT (core primitive)
========================================================= */

/**
 * Apply a signed stock delta to one item and append a movement.
 *
 * `qty` is signed: positive adds stock, negative removes it. The item's
 * stockQty is floored at 0 so a race or manual error can't go negative.
 *
 * Returns { ok: true, item } or { ok: false, reason }.
 */
export async function applyStockMovement({
  tenantId,
  itemId,
  type,
  qty,
  note = null,
  refOrderId = null,
  createdBy = null,
}) {
  await ensureSchema();

  const db = getDb();

  const delta = Number(qty);

  if (!Number.isFinite(delta) || delta === 0) {
    return { ok: false, reason: "invalid-qty" };
  }

  const { rows: itemRows } = await db.query(
    `
      SELECT id, "stockQty" FROM inventory_items
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [itemId, tenantId],
  );

  const item = itemRows[0];

  if (!item) {
    return { ok: false, reason: "missing" };
  }

  /*
   * Guard against overselling, but never hard-block a sale - stock is
   * floored at 0 (delta is clamped so the row can't go negative).
   */
  const current = Number(item.stockQty || 0);

  const appliedDelta = delta < 0 ? Math.max(delta, -current) : delta;

  const balanceAfter = current + appliedDelta;

  const { rows: updated } = await db.query(
    `
      UPDATE inventory_items
      SET "stockQty" = GREATEST(0, "stockQty" + $1)
      WHERE id = $2 AND "tenantId" = $3
      RETURNING *
    `,
    [appliedDelta, itemId, tenantId],
  );

  if (!updated[0]) {
    return { ok: false, reason: "missing" };
  }

  await db.query(
    `
      INSERT INTO stock_movements
        (id, "tenantId", "itemId", type, qty, note, "refOrderId", "createdBy", "createdAt")
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `,
    [
      uuid(),
      tenantId,
      itemId,
      type,
      appliedDelta,
      note,
      refOrderId,
      createdBy,
      new Date().toISOString(),
    ],
  );

  return { ok: true, item: updated[0], balanceAfter };
}

/* =========================================================
   ORDER-LINKED DEDUCT / RESTORE
========================================================= *//**
 * Deduct stock for a completed order.
 *
 * One movement per order item that is linked to an inventory item
 * (matched by orders.items[].productId). Idempotent per order+item:
 * re-running skips items already deducted for the same order.
 *
 * Best-effort: never throws; failures are logged and skipped.
 */
export async function deductStockForOrder(tenantId, orderId, items) {
  try {
    await ensureSchema();

    const db = getDb();

    if (!Array.isArray(items) || !items.length) {
      return { ok: true, deducted: 0 };
    }

    const hasInventory = await tenantHasInventory(tenantId);

    if (!hasInventory) {
      return { ok: true, deducted: 0, reason: "gating" };
    }

    /*
     * Map order items to inventory items via productId.
     */
    const productIds = [
      ...new Set(
        items
          .map((item) => item?.productId)
          .filter((id) => typeof id === "string" && id.length > 0),
      ),
    ];

    if (!productIds.length) {
      return { ok: true, deducted: 0 };
    }

    const { rows: linked } = await db.query(
      `
        SELECT id, "productId" FROM inventory_items
        WHERE "tenantId" = $1
          AND "productId" = ANY($2::text[])
          AND "isActive"
      `,
      [tenantId, productIds],
    );

    if (!linked.length) {
      return { ok: true, deducted: 0 };
    }

    const inventoryByProduct = Object.fromEntries(
      linked.map((row) => [row.productId, row.id]),
    );

    /*
     * Idempotency: movements already recorded for this order.
     */
    const { rows: existing } = await db.query(
      `
        SELECT "itemId" FROM stock_movements
        WHERE "refOrderId" = $1 AND "tenantId" = $2 AND type = 'sale'
      `,
      [orderId, tenantId],
    );

    const alreadyDeducted = new Set(existing.map((row) => row.itemId));

    let deducted = 0;

    for (const item of items) {
      if (!item?.productId) continue;

      const inventoryItemId = inventoryByProduct[item.productId];

      if (!inventoryItemId || alreadyDeducted.has(inventoryItemId)) {
        continue;
      }

      const qty = Math.abs(Number(item.qty || 0));

      if (!qty) continue;

      const result = await applyStockMovement({
        tenantId,
        itemId: inventoryItemId,
        type: "sale",
        qty: -qty,
        note: "Order completed",
        refOrderId: orderId,
      });

      if (result.ok) {
        deducted += 1;
      }
    }

    return { ok: true, deducted };
  } catch (error) {
    console.error("Stock deduction failed:", error);

    return { ok: false, error };
  }
}

/**
 * Restore stock when a completed order is cancelled.
 *
 * Reverses the 'sale' movements recorded for the order (one compensating
 * 'sale_cancel' movement each). Idempotent: order+item pairs already
 * restored are skipped.
 */
export async function restoreStockForOrder(tenantId, orderId) {
  try {
    await ensureSchema();

    const db = getDb();

    const hasInventory = await tenantHasInventory(tenantId);

    if (!hasInventory) {
      return { ok: true, restored: 0, reason: "gating" };
    }

    const { rows: sales } = await db.query(
      `
        SELECT id, "itemId", qty FROM stock_movements
        WHERE "refOrderId" = $1
          AND "tenantId" = $2
          AND type = 'sale'
      `,
      [orderId, tenantId],
    );

    if (!sales.length) {
      return { ok: true, restored: 0 };
    }

    const { rows: existingRestores } = await db.query(
      `
        SELECT "itemId" FROM stock_movements
        WHERE "refOrderId" = $1
          AND "tenantId" = $2
          AND type = 'sale_cancel'
      `,
      [orderId, tenantId],
    );

    const alreadyRestored = new Set(
      existingRestores.map((row) => row.itemId),
    );

    let restored = 0;

    for (const sale of sales) {
      if (alreadyRestored.has(sale.itemId)) {
        continue;
      }

      const result = await applyStockMovement({
        tenantId,
        itemId: sale.itemId,
        type: "sale_cancel",
        qty: Math.abs(Number(sale.qty || 0)),
        note: "Order cancelled - stock restored",
        refOrderId: orderId,
      });

      if (result.ok) {
        restored += 1;
      }
    }

    return { ok: true, restored };
  } catch (error) {
    console.error("Stock restore failed:", error);

    return { ok: false, error };
  }
}

function productQuantitiesForOrder(items) {
  const quantities = new Map();

  for (const item of normalizeOrderItems(items)) {
    if (item.resourceId || item._resource) continue;

    const productId = String(
      item.productId || item.catalogId || item.id || "",
    ).trim();

    if (!productId) continue;

    quantities.set(productId, (quantities.get(productId) || 0) + item.qty);
  }

  return quantities;
}

/**
 * Deduct tracked product stock when a manually entered order is completed.
 * Storefront checkout has already reserved stock before the order reaches
 * this path, so orders with a paymentMethod are left unchanged.
 */
export async function deductProductStockForOrder(tenantId, orderId) {
  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT status, items, "paymentMethod", "productStockDeducted"
        FROM orders
        WHERE id = $1 AND "tenantId" = $2
        FOR UPDATE
      `,
      [orderId, tenantId],
    );

    const order = rows[0];

    if (
      !order ||
      String(order.status || "").toLowerCase() !== "completed" ||
      order.paymentMethod ||
      order.productStockDeducted
    ) {
      await client.query("COMMIT");
      return { ok: true, deducted: 0 };
    }

    const requested = productQuantitiesForOrder(order.items);
    const productIds = [...requested.keys()].sort();
    const deductions = {};
    let deducted = 0;

    if (productIds.length) {
      const { rows: products } = await client.query(
        `
          SELECT id, "stockQty"
          FROM products
          WHERE "tenantId" = $1 AND id = ANY($2::text[])
          ORDER BY id
          FOR UPDATE
        `,
        [tenantId, productIds],
      );

      for (const product of products) {
        if (product.stockQty === null || product.stockQty === undefined) {
          continue;
        }

        const available = Math.max(0, Number(product.stockQty) || 0);
        const quantity = Math.min(available, requested.get(product.id) || 0);

        if (!quantity) continue;

        await client.query(
          `
            UPDATE products
            SET "stockQty" = "stockQty" - $1
            WHERE id = $2 AND "tenantId" = $3
          `,
          [quantity, product.id, tenantId],
        );

        deductions[product.id] = quantity;
        deducted += 1;
      }
    }

    await client.query(
      `
        UPDATE orders
        SET "productStockDeducted" = true, "productStockDeductions" = $1::jsonb
        WHERE id = $2 AND "tenantId" = $3
      `,
      [JSON.stringify(deductions), orderId, tenantId],
    );

    await client.query("COMMIT");
    return { ok: true, deducted };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Restore product stock deducted on completion when the order is cancelled
 * or reset. The stored quantities reflect the amount actually deducted.
 */
export async function restoreProductStockForOrder(tenantId, orderId) {
  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT status, "productStockDeducted", "productStockDeductions"
        FROM orders
        WHERE id = $1 AND "tenantId" = $2
        FOR UPDATE
      `,
      [orderId, tenantId],
    );

    const order = rows[0];
    const deductions =
      order?.productStockDeductions &&
      typeof order.productStockDeductions === "object"
        ? order.productStockDeductions
        : {};

    if (
      !order ||
      String(order.status || "").toLowerCase() === "completed" ||
      !order.productStockDeducted
    ) {
      await client.query("COMMIT");
      return { ok: true, restored: 0 };
    }

    const productIds = Object.keys(deductions).sort();
    let restored = 0;

    if (productIds.length) {
      const { rows: products } = await client.query(
        `
          SELECT id, "stockQty"
          FROM products
          WHERE "tenantId" = $1 AND id = ANY($2::text[])
          ORDER BY id
          FOR UPDATE
        `,
        [tenantId, productIds],
      );

      for (const product of products) {
        if (product.stockQty === null || product.stockQty === undefined) {
          continue;
        }

        const quantity = Math.max(0, Number(deductions[product.id]) || 0);

        if (!quantity) continue;

        await client.query(
          `
            UPDATE products
            SET "stockQty" = "stockQty" + $1
            WHERE id = $2 AND "tenantId" = $3
          `,
          [quantity, product.id, tenantId],
        );

        restored += 1;
      }
    }

    await client.query(
      `
        UPDATE orders
        SET
          "productStockDeducted" = false,
          "productStockDeductions" = '{}'::jsonb
        WHERE id = $1 AND "tenantId" = $2
      `,
      [orderId, tenantId],
    );

    await client.query("COMMIT");
    return { ok: true, restored };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
