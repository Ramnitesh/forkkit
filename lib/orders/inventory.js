import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb";
import { normalizeOrderItems } from "./order-items";
import { getTenantEnabledModules } from "../growth/wallet";
import { inTransaction, withTransaction } from "../core/transaction.mjs";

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
 *
 * The row is locked while it is read and written, and the stock and movement
 * are saved together. Pass `db` to make this part of the caller's transaction.
 */
export async function applyStockMovement({
  tenantId,
  itemId,
  type,
  qty,
  note = null,
  refOrderId = null,
  createdBy = null,
  db = null,
}) {
  await ensureSchema();

  const delta = Number(qty);

  if (!Number.isFinite(delta) || delta === 0) {
    return { ok: false, reason: "invalid-qty" };
  }

  const movement = { tenantId, itemId, type, delta, note, refOrderId, createdBy };

  return inTransaction(db || getDb(), (client) => writeStockMovement(client, movement));
}

async function writeStockMovement(
  db,
  { tenantId, itemId, type, delta, note, refOrderId, createdBy },
) {
  const { rows: itemRows } = await db.query(
    `
      SELECT id, "stockQty" FROM inventory_items
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
      FOR UPDATE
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
========================================================= *//*
 * Makes requests for one order take turns (until the transaction ends), then
 * reports per inventory item what that order still holds.
 */
async function lockOrderStock(client, tenantId, orderId) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
    `order-stock:${tenantId}:${orderId}`,
  ]);

  const { rows } = await client.query(
    `
      SELECT "itemId",
             COALESCE(SUM(qty), 0) AS net,
             COUNT(*) FILTER (WHERE type = 'sale') AS sales,
             COUNT(*) FILTER (WHERE type = 'sale_cancel') AS cancels
      FROM stock_movements
      WHERE "refOrderId" = $1
        AND "tenantId" = $2
        AND type IN ('sale', 'sale_cancel')
      GROUP BY "itemId"
    `,
    [orderId, tenantId],
  );

  return new Map(
    rows.map((row) => {
      const quantity = Math.max(0, -Number(row.net));
      /* A sale taken when stock was already 0 nets to nothing but still counts
         until it is cancelled. */
      const deducted =
        quantity > 0 || (Number(row.sales) > 0 && Number(row.cancels) === 0);
      return [row.itemId, { quantity, deducted }];
    }),
  );
}

/**
 * Deduct stock for a completed order.
 *
 * One movement per order item that is linked to an inventory item
 * (matched by orders.items[].productId). Idempotent: an item whose deduction
 * is still outstanding is skipped, and one that was restored after a
 * cancellation is deducted again. All lines are saved together.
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

    const deducted = await withTransaction(db, async (client) => {
      const outstanding = await lockOrderStock(client, tenantId, orderId);

      let count = 0;

      for (const item of items) {
        if (!item?.productId) continue;

        const inventoryItemId = inventoryByProduct[item.productId];

        if (!inventoryItemId || outstanding.get(inventoryItemId)?.deducted) {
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
          db: client,
        });

        if (result.ok) {
          count += 1;
        }
      }

      return count;
    });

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

    const restored = await withTransaction(db, async (client) => {
      const outstanding = await lockOrderStock(client, tenantId, orderId);

      let count = 0;

      for (const [itemId, { quantity }] of outstanding) {
        if (!quantity) continue;

        const result = await applyStockMovement({
          tenantId,
          itemId,
          type: "sale_cancel",
          qty: quantity,
          note: "Order cancelled - stock restored",
          refOrderId: orderId,
          db: client,
        });

        if (result.ok) {
          count += 1;
        }
      }

      return count;
    });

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

function shouldHoldProductStock({ status, paymentMethod, productStockDeductions }) {
  const current = String(status || "").toLowerCase();

  if (!paymentMethod) return current === "completed";

  return current !== "cancelled" && Object.keys(productStockDeductions || {}).length > 0;
}

/**
 * Takes tracked product stock for an order that should hold it and does not.
 *
 * An order entered by the business holds stock while it is completed. A
 * storefront order (it has a paymentMethod) takes its stock at checkout and
 * holds it until cancelled; `productStockDeductions` keeps what it took, so a
 * reopened order takes it again. Storefront orders without that record were
 * placed before it was saved and are left alone.
 */
export async function deductProductStockForOrder(tenantId, orderId) {
  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT status, items, "paymentMethod", "productStockDeducted", "productStockDeductions"
        FROM orders
        WHERE id = $1 AND "tenantId" = $2
        FOR UPDATE
      `,
      [orderId, tenantId],
    );

    const order = rows[0];

    if (!order || order.productStockDeducted || !shouldHoldProductStock(order)) {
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

        /* A storefront record keeps the product even when none was left. */
        if (!quantity && !order.paymentMethod) continue;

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
        SELECT status, "paymentMethod", "productStockDeducted", "productStockDeductions"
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

    const status = String(order?.status || "").toLowerCase();
    const stillHeld = order?.paymentMethod ? status !== "cancelled" : status === "completed";

    if (!order || stillHeld || !order.productStockDeducted) {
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
          "productStockDeductions" = $3::jsonb
        WHERE id = $1 AND "tenantId" = $2
      `,
      [orderId, tenantId, JSON.stringify(order.paymentMethod ? deductions : {})],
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

/*
 * Deletes an order on the caller's transaction. A storefront order that is not
 * completed still holds stock nobody will receive, so that goes back first. A
 * completed one was sold, and a cancelled one has already returned it.
 */
export async function deleteOrderReturningStock(client, tenantId, orderId) {
  await client.query(`SELECT 1 FROM orders WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`, [orderId, tenantId]);

  await client.query(
    `
      UPDATE products AS p
      SET "stockQty" = p."stockQty" + taken.value::int
      FROM orders AS o, jsonb_each_text(o."productStockDeductions") AS taken
      WHERE o.id = $1
        AND o."tenantId" = $2
        AND o."paymentMethod" IS NOT NULL
        AND o."productStockDeducted"
        AND lower(o.status) <> 'completed'
        AND p.id = taken.key
        AND p."tenantId" = $2
        AND p."stockQty" IS NOT NULL
    `,
    [orderId, tenantId],
  );

  return client.query(`DELETE FROM orders WHERE id = $1 AND "tenantId" = $2`, [orderId, tenantId]);
}

/** Makes product stock match the order's status. Safe to call repeatedly. */
export async function syncProductStockForOrder(tenantId, orderId) {
  await deductProductStockForOrder(tenantId, orderId);
  await restoreProductStockForOrder(tenantId, orderId);
}
