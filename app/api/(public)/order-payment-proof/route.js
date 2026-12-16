import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { phoneLookupDigits } from "@/lib/core/phone";

import { err, json } from "@/api/_lib/helpers";
import { verifyToken } from "@/lib/auth/auth";
import { customerSessionToken } from "@/lib/auth/session-cookies.mjs";
import {
  attachPaymentProof,
  settleUpiPaymentFromProof,
} from "@/lib/payments/payment-proof";

/*
 * Customer-facing UPI proof upload.
 *
 * Signed-in customers are scoped by their verified token. A guest who placed
 * the order can still attach proof by supplying the tenant slug and the phone
 * number printed on that order - both are checked against the stored row
 * before anything is written. The image itself goes through the same
 * Cloudinary optimizer used by the business uploaders.
 */

const OWNED_ORDER_QUERY = `
  SELECT
    id,
    "tenantId",
    customer,
    status,
    mode,
    total,
    "pointsRedeemed",
    discount,
    "paymentAmount",
    "walletApplied",
    "membershipWalletPaid",
    "paymentStatus",
    "paymentSource",
    "paymentType",
    payments
  FROM orders
  WHERE id = $1
    AND "tenantId" = $2
    AND (
      ($5::boolean AND "customerId" = $3)
      OR (
        cardinality($4::text[]) > 0
        AND regexp_replace(coalesce(customer->>'phone', ''), '\\D', '', 'g') = ANY($4::text[])
      )
    )
  LIMIT 1
`;

export async function POST(request) {
  const form = await request.formData().catch(() => null);

  if (!form) return err("Invalid upload", 400);

  const orderId = String(form.get("orderId") || "");
  const file = form.get("file");

  if (!orderId) return err("orderId is required", 400);

  const { token, refused } = customerSessionToken(request);
  if (refused) return err("forbidden", 403);

  const payload = verifyToken(token);
  const hasCustomerToken =
    payload?.role === "customer" && Boolean(payload.customerId);

  try {
    await ensureSchema();

    const db = getDb();

    let tenantId = hasCustomerToken ? payload.tenantId : null;

    if (!tenantId) {
      const tenantSlug = String(form.get("tenantSlug") || "");

      if (!tenantSlug) return err("unauthorized", 401);

      const { rows: tenantRows } = await db.query(
        `SELECT id FROM tenants WHERE slug = $1 LIMIT 1`,
        [tenantSlug],
      );

      tenantId = tenantRows[0]?.id || null;
    }

    if (!tenantId) return err("tenant not found", 404);

    const phone = phoneLookupDigits(form.get("phone"));

    if (!hasCustomerToken && !phone.length) {
      return err("unauthorized", 401);
    }

    const { rows } = await db.query(OWNED_ORDER_QUERY, [
      orderId,
      tenantId,
      hasCustomerToken ? payload.customerId : null,
      phone,
      hasCustomerToken,
    ]);

    const order = rows[0];

    if (!order) return err("Order not found", 404);

    if (String(order.status || "").toLowerCase() === "cancelled") {
      return err("This order was cancelled", 409);
    }

    const result = await attachPaymentProof({
      orderId: order.id,
      tenantId: order.tenantId,
      file,
    });

    if (result.error) return err(result.error, 400);

    /*
     * A customer screenshot is confirmation too: mark the UPI payment paid and
     * apply the same configured order-status move the register uses.
     */
    const { rows: tenantRows } = await db.query(
      `SELECT "posSettings", "orderStatusSettings", template FROM tenants WHERE id = $1 LIMIT 1`,
      [order.tenantId],
    );

    const settlement = await settleUpiPaymentFromProof({
      order,
      tenant: tenantRows[0] || {},
    });

    return json({ success: true, url: result.url, ...settlement });
  } catch (uploadError) {
    console.error(uploadError);
    return err("Could not attach the payment screenshot", 500);
  }
}
