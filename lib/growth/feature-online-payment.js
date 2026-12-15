/*
 * Buying features with Cashfree: the system confirms the payment itself, so the
 * business does not wait for a platform admin.
 *
 * The browser only says which Cashfree order it paid. Whether that order was
 * paid, for how much, and by whom is read from Cashfree here, never taken from
 * the request. Anything that does not match cleanly is left as a pending
 * request for an admin, the same as a UPI payment.
 */
import { cashfreeConfigError, fetchCashfreeOrder } from "../payments/cashfree.js";
import { createFeatureRequest, approveFeatureRequest } from "./feature-payments.js";

/** Recorded as the approver and shown in the platform audit log. */
export const SYSTEM_APPROVER = Object.freeze({ id: null, userId: null, name: "System (Cashfree)" });

/** The Cashfree customer an order is created for; ties the order to one business. */
export function cashfreeCustomerId(tenantId) {
  return `tenant_${tenantId}`;
}

const cents = (value) => Math.round(Number(value) * 100);

/**
 * Returns { ok: true, approved, request, activations?, reason? } or
 * { ok: false, status, error }. `approved: false` means the payment is on record
 * and waiting for an admin; `reason` says why it was not approved.
 */
export async function purchaseFeaturesWithCashfree({
  tenantId,
  featureKeys,
  couponCode = null,
  cashfreeOrderId,
}) {
  const orderId = String(cashfreeOrderId || "").trim();

  if (!orderId) return { ok: false, status: 400, error: "Cashfree order is required." };

  const misconfigured = cashfreeConfigError();

  if (misconfigured) return { ok: false, status: 503, error: misconfigured };

  let order;

  try {
    order = await fetchCashfreeOrder(orderId);
  } catch (error) {
    console.error("Cashfree order check failed:", error);

    return {
      ok: false,
      status: 502,
      error: `We could not confirm your payment with Cashfree yet. Please try again in a minute. Your order reference is ${orderId}.`,
    };
  }

  if (!order.paid) {
    return {
      ok: false,
      status: 402,
      error: `Payment is ${order.orderStatus || "not confirmed"}. Please try again once it completes.`,
    };
  }

  if (order.customerId !== cashfreeCustomerId(tenantId)) {
    return { ok: false, status: 403, error: "This payment does not belong to your business." };
  }

  /* One Cashfree order buys once: createFeatureRequest refuses a reused reference. */
  const created = await createFeatureRequest({
    tenantId,
    featureKeys,
    upiTransactionId: `Cashfree:${order.orderId}`,
    couponCode,
  });

  if (!created.ok) {
    return { ok: false, status: 400, error: created.error, request: created.request || null };
  }

  const { request } = created;

  if (cents(order.amount) !== cents(request.amount)) {
    return { ok: true, approved: false, request, reason: "amount_mismatch" };
  }

  const approval = await approveFeatureRequest({
    requestId: request.id,
    admin: SYSTEM_APPROVER,
    adminNote: `Approved automatically: Cashfree order ${order.orderId} is paid.`,
  });

  if (!approval.ok) {
    console.error(`Auto-approval of feature request ${request.id} failed:`, approval.error);

    return { ok: true, approved: false, request, reason: approval.error };
  }

  return { ok: true, approved: true, request: approval.request, activations: approval.activations };
}
