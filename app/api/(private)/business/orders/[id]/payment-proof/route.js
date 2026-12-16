import { getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import {
  attachPaymentProof,
  settleUpiPaymentFromProof,
} from "@/lib/payments/payment-proof";

const ORDER_QUERY = `
  SELECT
    id,
    "tenantId",
    mode,
    status,
    total,
    "pointsRedeemed",
    discount,
    "paymentAmount",
    "walletApplied",
    "membershipWalletPaid",
    "paymentStatus",
    "paymentSource",
    "paymentType",
    payments,
    customer
  FROM orders
  WHERE id = $1
    AND "tenantId" = $2
  LIMIT 1
`;

/** POST /api/business/orders/:id/payment-proof - settle a UPI order by proof. */
export async function POST(request, { params }) {
  const { user, error } = await requirePermission(request, "orders", "edit");

  if (error) return error;

  const { id: orderId } = await params;

  if (!orderId) return err("Order is required", 400);

  try {
    const db = getDb();

    const { rows } = await db.query(ORDER_QUERY, [orderId, user.tenantId]);

    const order = rows[0];

    if (!order) return err("Order not found", 404);

    if (String(order.status || "").toLowerCase() === "cancelled") {
      return err("This order was cancelled", 409);
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");

    const result = await attachPaymentProof({
      orderId: order.id,
      tenantId: order.tenantId,
      file,
    });

    if (result.error) return err(result.error, 400);

    /*
     * A UPI screenshot at the counter is confirmation that the money arrived.
     * Settle exactly the same way the Charge button does: UPI becomes the
     * payment rail, the outstanding balance is collected, and the order status
     * follows the tenant's configured status-on-payment rule.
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
    console.error("Payment proof upload error:", uploadError);
    return err("Could not attach the payment screenshot", 500);
  }
}
