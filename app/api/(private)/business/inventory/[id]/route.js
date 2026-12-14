import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tenantHasInventory, applyStockMovement } from "@/lib/orders/inventory";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const ADJUSTMENT_TYPES = [
  "purchase",
  "waste",
  "damage",
  "expiry",
  "adjustment",
];

/**
 * PATCH /api/business/inventory/[id]
 *
 * Two modes:
 *  - Detail edit: { name?, sku?, unit?, productId?, lowStockThreshold?,
 *    expiryDate?, isActive? } - direct field updates.
 *  - Stock adjustment: { adjust: { type, qty, note? } } - signed-delta
 *    flow that also appends a stock_movements ledger entry.
 */
export async function PATCH(request, ctx) {
  const { user, error } = await requirePermission(request, "inventory", "edit");

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await ctx.params;

    const hasInventory = await tenantHasInventory(user.tenantId);

    if (!hasInventory) {
      return err("Upgrade your plan to use inventory", 403);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.inventory, body);
    if (invalid) return invalid;

    /* ---------------------------------------------------------
       STOCK ADJUSTMENT MODE
    --------------------------------------------------------- */
    if (body?.adjust && typeof body.adjust === "object") {
      const type = String(body.adjust.type || "").trim();

      if (!ADJUSTMENT_TYPES.includes(type)) {
        return err("Invalid adjustment type", 400);
      }

      const rawQty = Number(body.adjust.qty);

      if (!Number.isFinite(rawQty) || rawQty === 0) {
        return err("Adjustment quantity must be a non-zero number", 400);
      }

      /*
       * UI sends positive numbers with a direction; API also accepts
       * pre-signed values. Purchases must be positive, write-offs
       * (waste/damage/expiry) must be negative, adjustments either way.
       */
      const sign = type === "purchase" ? 1 : type === "adjustment" ? (rawQty < 0 ? -1 : 1) : -1;

      const qty = sign * Math.abs(rawQty);

      const result = await applyStockMovement({
        tenantId: user.tenantId,
        itemId: id,
        type,
        qty,
        note: String(body.adjust.note || "").trim() || null,
        createdBy: user.userId || null,
      });

      if (!result.ok) {
        if (result.reason === "missing") {
          return err("Item not found", 404);
        }

        return err("Invalid adjustment", 400);
      }

      return json({ success: true, item: result.item });
    }

    /* ---------------------------------------------------------
       DETAIL EDIT MODE
    --------------------------------------------------------- */
    const setParts = [];
    const values = [];
    let index = 1;

    const push = (column, value) => {
      setParts.push(`"${column}"=$${index++}`);
      values.push(value);
    };

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name) {
        return err("Item name cannot be empty", 400);
      }

      push("name", name);
    }

    if (body.sku !== undefined) {
      push("sku", String(body.sku || "").trim() || null);
    }

    if (body.unit !== undefined) {
      const unit = String(body.unit || "").trim().toLowerCase();

      if (!["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"].includes(unit)) {
        return err("Invalid unit", 400);
      }

      push("unit", unit);
    }

    if (body.productId !== undefined) {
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

      push("productId", productId);
    }

    if (body.lowStockThreshold !== undefined) {
      push(
        "lowStockThreshold",
        Math.max(0, Number(body.lowStockThreshold || 0) || 0),
      );
    }

    if (body.expiryDate !== undefined) {
      push(
        "expiryDate",
        typeof body.expiryDate === "string" && body.expiryDate.trim()
          ? body.expiryDate.trim()
          : null,
      );
    }

    if (body.isActive !== undefined) {
      push("isActive", Boolean(body.isActive));
    }

    if (!setParts.length) {
      return err("Nothing to update", 400);
    }

    const { rows: updated } = await db.query(
      `
        UPDATE inventory_items
        SET ${setParts.join(", ")}
        WHERE id = $${index} AND "tenantId" = $${index + 1}
        RETURNING *
      `,
      [...values, id, user.tenantId],
    );

    if (!updated[0]) {
      return err("Item not found", 404);
    }

    return json({ success: true, item: updated[0] });
  } catch (e) {
    console.error("Inventory update error:", e);
    return err("Failed to update item", 500);
  }
}

/**
 * DELETE /api/business/inventory/[id] - remove an item.
 * Movements cascade; sale history on invoices/orders is untouched.
 */
export async function DELETE(request, ctx) {
  const { user, error } = await requirePermission(request, "inventory", "delete");

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await ctx.params;

    const hasInventory = await tenantHasInventory(user.tenantId);

    if (!hasInventory) {
      return err("Upgrade your plan to use inventory", 403);
    }

    const { rows: deleted } = await db.query(
      `
        DELETE FROM inventory_items
        WHERE id = $1 AND "tenantId" = $2
        RETURNING id
      `,
      [id, user.tenantId],
    );

    if (!deleted[0]) {
      return err("Item not found", 404);
    }

    return json({ success: true });
  } catch (e) {
    console.error("Inventory delete error:", e);
    return err("Failed to delete item", 500);
  }
}

/**
 * GET /api/business/inventory/[id] - item detail + movement history.
 */
export async function GET(request, ctx) {
  const { user, error } = await requirePermission(request, "inventory", "read");

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await ctx.params;

    const hasInventory = await tenantHasInventory(user.tenantId);

    if (!hasInventory) {
      return err("Upgrade your plan to use inventory", 403);
    }

    const [itemResult, movementResult] = await Promise.all([
      db.query(
        `
          SELECT * FROM inventory_items
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [id, user.tenantId],
      ),
      db.query(
        `
          SELECT id, type, qty, note, "refOrderId", "createdAt"
          FROM stock_movements
          WHERE "itemId" = $1 AND "tenantId" = $2
          ORDER BY "createdAt" DESC
          LIMIT 50
        `,
        [id, user.tenantId],
      ),
    ]);

    if (!itemResult.rows[0]) {
      return err("Item not found", 404);
    }

    return json({ item: itemResult.rows[0], movements: movementResult.rows });
  } catch (e) {
    console.error("Inventory detail error:", e);
    return err("Failed to load item", 500);
  }
}
