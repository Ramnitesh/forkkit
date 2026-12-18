import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { phoneLookupDigits } from "@/lib/core/phone";

import { err, json, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import {
  getOrderAmountDue,
  isCashfreeActive,
} from "@/lib/payments/payment-settings";
import {
  resolveStatusOnPayment,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos/pos-settings";
import {
  createCashfreeOrder,
  fetchCashfreeOrder,
} from "@/lib/payments/cashfree";
import { loadTenantCashfree } from "@/lib/payments/tenant-cashfree";
import {
  kindForMode,
  resolveOrderStatusSettings,
} from "@/lib/orders/order-status-config";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/*
 * Hosted checkout for storefront orders.
 *
 * Only the owner of an order may start or complete its payment. The amount is
 * always recomputed from the stored order (never from the browser), and the
 * Cashfree order id is saved on the order so the webhook and the customer's
 * Pay Now button refer to the same payment.
 */

const OWNED_ORDER_QUERY = `
  SELECT
    id,
    "tenantId",
    "tenantSlug",
    customer,
    status,
    mode,
    "paymentStatus",
    "paymentAmount",
    "paymentMethod",
    "paymentReference",
    "walletApplied",
    "membershipWalletPaid",
    "pointsRedeemed",
    discount,
    total
  FROM orders
  WHERE id = $1
    AND "tenantId" = $2
    AND (
      "customerId" = $3
      OR (
        "customerId" IS NULL
        AND cardinality($4::text[]) > 0
        AND regexp_replace(coalesce(customer->>'phone', ''), '\\D', '', 'g') = ANY($4::text[])
      )
    )
  LIMIT 1
`;

function orderCustomer(order) {
  let snapshot = order.customer;

  if (typeof snapshot === "string") {
    try {
      snapshot = JSON.parse(snapshot);
    } catch {
      snapshot = {};
    }
  }

  snapshot = snapshot && typeof snapshot === "object" ? snapshot : {};

  return {
    id: order.id,
    name: snapshot.name || "Customer",
    phone: snapshot.phone || "9999999999",
    email: snapshot.email || "customer@example.com",
  };
}

function returnUrlFor(value, order) {
  const expectedPath = `/t/${order.tenantSlug}/account/order/${order.id}`;

  try {
    const parsed = new URL(String(value || ""));
    if (parsed.pathname === expectedPath) return parsed.toString();
  } catch {
    /* Fall through to the configured site origin. */
  }

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");

  return `${origin}${expectedPath}?payment=returned`;
}

/* Cashfree only accepts a public https address for its payment callback. */
function webhookUrlFor(tenantId) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || "";

  return origin.startsWith("https://")
    ? `${origin}/api/cashfree/tenant-webhook/${encodeURIComponent(tenantId)}`
    : undefined;
}

/*
 * Collecting money may also advance the order, but only when the owner opted
 * in under Settings -> Orders & delivery. resolveStatusOnPayment keeps terminal records
 * untouched and ignores delivery-only steps on pickup/dine-in orders.
 */
function configuredStatusMove(tenant, order) {
  const statusConfig = resolveOrderStatusSettings(tenant);

  return resolveStatusOnPayment({
    statusOnPayment: resolveStatusOnPaymentSetting(tenant, statusConfig),
    mode: order.mode,
    currentStatus: order.status,
    statusConfig,
    kind: kindForMode(order.mode),
  }).status;
}

export async function POST(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const invalid = refuseBody(publicBodies.orderPayment, body);
  if (invalid) return invalid;
  const action = String(body.action || "start").toLowerCase();
  const orderId = String(body.orderId || "");

  if (!["start", "complete"].includes(action)) {
    return err("Unsupported action", 400);
  }

  if (!orderId) return err("orderId is required", 400);

  try {
    await ensureSchema();

    const db = getDb();
    const phone = phoneLookupDigits(customer.phone);

    const { rows } = await db.query(OWNED_ORDER_QUERY, [
      orderId,
      customer.tenantId,
      customer.customerId,
      phone,
    ]);

    const order = rows[0];

    if (!order) return err("Order not found", 404);

    if (String(order.status || "").toLowerCase() === "cancelled") {
      return err("This order was cancelled", 409);
    }

    const { rows: tenantRows } = await db.query(
      `SELECT id, name, template, "paymentSettings", "posSettings", "orderStatusSettings" FROM tenants WHERE id = $1`,
      [customer.tenantId],
    );

    const tenant = tenantRows[0];

    if (!tenant || !isCashfreeActive(tenant)) {
      return err("Online payment is not enabled for this store", 403);
    }

    const statusAfterPayment = configuredStatusMove(tenant, order);

    /*
     * A webhook can settle the order before the browser comes back. Still
     * apply the configured status move here so that path is not left stuck on
     * the old status.
     */
    if (String(order.paymentStatus || "").toLowerCase() === "paid") {
      if (statusAfterPayment) {
        await db.query(
          `
            UPDATE orders
            SET status = $2
            WHERE id = $1
              AND "tenantId" = $3
              AND status IS DISTINCT FROM $2
          `,
          [order.id, statusAfterPayment, customer.tenantId],
        );
      }

      return json({
        success: true,
        paid: true,
        alreadyPaid: true,
        amount: order.paymentAmount || 0,
        status: statusAfterPayment || order.status,
      });
    }

    const amount = getOrderAmountDue(order);

    if (!(amount > 0)) {
      return json({ success: true, paid: true, nothingToPay: true, amount: 0 });
    }

    /* The money goes to the business's own Cashfree account, never ours. */
    const credentials = await loadTenantCashfree(db, customer.tenantId);

    if (!credentials) {
      return err("Online payment is not set up for this store", 503);
    }

    if (action === "start") {
      try {
        const created = await createCashfreeOrder({
          amount,
          customer: orderCustomer(order),
          returnUrl: returnUrlFor(body.returnUrl, order),
          credentials,
          notifyUrl: webhookUrlFor(customer.tenantId),
        });

        await db.query(
          `
            UPDATE orders
            SET "paymentReference" = $2,
                "paymentStatus" = 'pending',
                "paymentMethod" = 'online',
                "paymentSource" = 'external'
            WHERE id = $1 AND "tenantId" = $3
          `,
          [order.id, created.orderId, customer.tenantId],
        );

        return json({
          success: true,
          orderId: created.orderId,
          paymentSessionId: created.paymentSessionId,
          amount,
          environment: credentials.environment,
        });
      } catch (e) {
        return err(e.message || "Could not start the payment", 502);
      }
    }

    /* action === "complete": trust Cashfree, not the browser. */
    if (!order.paymentReference) {
      return err("No payment has been started for this order", 409);
    }

    try {
      const verified = await fetchCashfreeOrder(order.paymentReference, credentials);

      if (!verified.paid) {
        return json({
          success: false,
          paid: false,
          status: verified.orderStatus || "PENDING",
          amount,
        });
      }

      await db.query(
        `
          UPDATE orders
          SET "paymentStatus" = 'paid',
              "paymentAmount" = $2,
              "paymentType" = 'online',
              "paymentSource" = 'external',
              "paymentReference" = $3,
              status = COALESCE($5, status)
          WHERE id = $1
            AND "tenantId" = $4
            AND coalesce("paymentStatus", '') != 'paid'
        `,
        [
          order.id,
          Number(verified.amount ?? amount) || amount,
          order.paymentReference,
          customer.tenantId,
          statusAfterPayment,
        ],
      );

      return json({
        success: true,
        paid: true,
        amount: Number(verified.amount ?? amount) || amount,
        paymentRef: verified.paymentRef || order.paymentReference,
        status: statusAfterPayment || order.status,
      });
    } catch (e) {
      return err(e.message || "Could not verify the payment", 502);
    }
  } catch (e) {
    console.error("Order payment error:", e);

    return err("Could not process the payment", 500);
  }
}
