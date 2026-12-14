/*
 * Platform coupon codes. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import crypto from "crypto";
import { json } from "@/api/_lib/platform/shared";

export async function couponsGet(context) {
  const { db, action } = context;

  if (action === "coupon-codes") {
    const result = await db.query(`
        SELECT
          id,
          code,
          "discountType" AS "discountType",
          "discountValue" AS "discountValue",
          "maxUses" AS "maxUses",
          "usedCount" AS "usedCount",
          active,
          "expiresAt" AS "expiresAt",
          "createdAt" AS "createdAt"
        FROM coupon_codes
        ORDER BY "createdAt" DESC
      `);

    return json({ couponCodes: result.rows });
  }
}

export async function couponsPost(context) {
  const { body, db, action } = context;

  if (action === "create-coupon-code") {
    const {
      code,
      discountType = "percent",
      discountValue,
      maxUses,
      expiresAt,
      active = true,
    } = body;
    const normalizedCode = String(code || "")
      .trim()
      .toUpperCase();
    const numericValue = Number(discountValue);
    const numericMaxUses =
      maxUses === "" || maxUses === null || maxUses === undefined
        ? null
        : Number(maxUses);

    if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
      return json(
        { error: "Code must be 3-40 letters, numbers, _ or -." },
        400,
      );
    }

    if (!["percent", "fixed"].includes(discountType)) {
      return json({ error: "Discount type must be percent or fixed." }, 400);
    }

    if (
      !Number.isFinite(numericValue) ||
      numericValue <= 0 ||
      (discountType === "percent" && numericValue > 100)
    ) {
      return json({ error: "Invalid discount value." }, 400);
    }

    if (
      numericMaxUses !== null &&
      (!Number.isInteger(numericMaxUses) || numericMaxUses < 1)
    ) {
      return json(
        { error: "Max uses must be a positive whole number." },
        400,
      );
    }

    try {
      const result = await db.query(
        `
            INSERT INTO coupon_codes (
              id, code, "discountType", "discountValue", "maxUses", active, "expiresAt", "createdAt"
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()::text)
            RETURNING *
          `,
        [
          crypto.randomUUID(),
          normalizedCode,
          discountType,
          numericValue,
          numericMaxUses,
          active !== false,
          expiresAt || null,
        ],
      );

      return json({ success: true, couponCode: result.rows[0] }, 201);
    } catch (error) {
      if (error?.code === "23505") {
        return json({ error: "Coupon code already exists." }, 400);
      }

      throw error;
    }
  }

  if (action === "toggle-coupon-code") {
    const result = await db.query(
      `
          UPDATE coupon_codes
          SET active = $1
          WHERE id = $2
          RETURNING *
        `,
      [body.active === true, body.id],
    );

    if (!result.rows[0])
      return json({ error: "Coupon code not found." }, 404);

    return json({ success: true, couponCode: result.rows[0] });
  }

  if (action === "update-coupon-code") {
    const {
      id,
      code,
      discountType = "percent",
      discountValue,
      maxUses,
      expiresAt,
      active,
    } = body;

    if (!id) return json({ error: "Coupon code id is required." }, 400);

    const existing = await db.query(
      `SELECT * FROM coupon_codes WHERE id = $1`,
      [id],
    );

    if (!existing.rows[0])
      return json({ error: "Coupon code not found." }, 404);

    const normalizedCode = String(code ?? existing.rows[0].code)
      .trim()
      .toUpperCase();
    const numericValue = Number(
      discountValue ?? existing.rows[0].discountValue,
    );
    const rawMaxUses =
      maxUses === undefined ? existing.rows[0].maxUses : maxUses;
    const numericMaxUses =
      rawMaxUses === "" || rawMaxUses === null || rawMaxUses === undefined
        ? null
        : Number(rawMaxUses);

    if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
      return json(
        { error: "Code must be 3-40 letters, numbers, _ or -." },
        400,
      );
    }

    if (!["percent", "fixed"].includes(discountType)) {
      return json({ error: "Discount type must be percent or fixed." }, 400);
    }

    if (
      !Number.isFinite(numericValue) ||
      numericValue <= 0 ||
      (discountType === "percent" && numericValue > 100)
    ) {
      return json({ error: "Invalid discount value." }, 400);
    }

    if (
      numericMaxUses !== null &&
      (!Number.isInteger(numericMaxUses) || numericMaxUses < 1)
    ) {
      return json(
        { error: "Max uses must be a positive whole number." },
        400,
      );
    }

    if (
      numericMaxUses !== null &&
      numericMaxUses < Number(existing.rows[0].usedCount || 0)
    ) {
      return json(
        {
          error: `Max uses cannot be below the ${existing.rows[0].usedCount} already recorded.`,
        },
        400,
      );
    }

    try {
      const result = await db.query(
        `
            UPDATE coupon_codes
            SET
              code = $2,
              "discountType" = $3,
              "discountValue" = $4,
              "maxUses" = $5,
              "expiresAt" = $6,
              active = $7
            WHERE id = $1
            RETURNING *
          `,
        [
          id,
          normalizedCode,
          discountType,
          numericValue,
          numericMaxUses,
          expiresAt || null,
          active === undefined ? existing.rows[0].active : active === true,
        ],
      );

      if (!result.rows[0])
        return json({ error: "Coupon code not found." }, 404);

      return json({ success: true, couponCode: result.rows[0] });
    } catch (error) {
      if (error?.code === "23505") {
        return json({ error: "Coupon code already exists." }, 400);
      }

      throw error;
    }
  }

  if (action === "delete-coupon-code") {
    if (!body.id) return json({ error: "Coupon code id is required." }, 400);

    const result = await db.query(
      `
          DELETE FROM coupon_codes
          WHERE id = $1
          RETURNING id, code
        `,
      [body.id],
    );

    if (!result.rows[0])
      return json({ error: "Coupon code not found." }, 404);

    return json({ success: true, deleted: result.rows[0] });
  }
}
