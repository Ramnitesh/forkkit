/*
 * Shared UPI payment-proof storage.
 *
 * Both the customer (cart / account order) and the POS operator can attach a
 * screenshot of the UPI confirmation. The uploaded image is optimized and
 * stored on Cloudinary, and only its URL is persisted on the order so every
 * order view can render the same proof.
 */

import { uploadImage } from "@/api/_lib/media";
import { getDb } from "@/lib/core/mongodb";
import { getOrderAmountDue } from "@/lib/payments/payment-settings";
import { normalizeOrderPayments } from "@/lib/payments/order-payments";
import { roundMoney } from "@/lib/orders/order-pricing";
import {
  resolveStatusOnPayment,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos/pos-settings";
import {
  kindForMode,
  resolveOrderStatusSettings,
} from "@/lib/orders/order-status-config";

export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/**
 * Validate the multipart file and read it into a Buffer.
 * Returns `{ error }` or `{ buffer }`.
 */
export async function readProofFile(file) {
  if (!file || typeof file.arrayBuffer !== "function") {
    return { error: "Choose a payment screenshot to upload" };
  }

  if (!String(file.type || "").startsWith("image/")) {
    return { error: "The payment proof must be an image" };
  }

  if (Number(file.size || 0) > MAX_PROOF_BYTES) {
    return { error: "The screenshot must be 5 MB or smaller" };
  }

  return { buffer: Buffer.from(await file.arrayBuffer()) };
}

/**
 * Validate, upload and attach the proof to one order.
 * Returns `{ error }` or `{ url }`.
 */
export async function attachPaymentProof({ orderId, tenantId, file }) {
  if (!orderId || !tenantId) {
    return { error: "Order could not be identified" };
  }

  const checked = await readProofFile(file);

  if (checked.error) return { error: checked.error };

  try {
    const uploaded = await uploadImage({
      buffer: checked.buffer,
      storefrontId: tenantId,
      folder: `orders/${orderId}`,
      type: "upi-proof",
    });

    await getDb().query(
      `
        UPDATE orders
        SET "paymentScreenshot" = $2
        WHERE id = $1
          AND "tenantId" = $3
      `,
      [orderId, uploaded.url, tenantId],
    );

    return { url: uploaded.url };
  } catch (error) {
    console.error("payment proof upload failed", error);
    return { error: "Could not upload the payment screenshot. Please try again." };
  }
}

function existingPayments(value) {
  let parsed = value;

  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }

  const normalized = normalizeOrderPayments(parsed);

  return normalized.ok ? normalized.payments : [];
}

/**
 * Treat an attached UPI screenshot as confirmation the money arrived.
 *
 * Both the POS operator and the customer upload the same proof, so both paths
 * settle the same way: the outstanding balance is recorded as an external UPI
 * payment, paymentStatus becomes `paid`, and the order moves to the status the
 * tenant chose under "Order status on payment collection".
 */
export async function settleUpiPaymentFromProof({ order, tenant }) {
  if (!order?.id || !tenant) {
    throw new Error("Order and tenant are required to settle UPI proof");
  }

  const dueNow = getOrderAmountDue(order);
  const alreadyCollected = Math.max(0, Number(order.paymentAmount || 0));
  const paymentAmount = roundMoney(alreadyCollected + dueNow);
  const payments = existingPayments(order.payments);

  if (dueNow > 0) {
    const upiPayment = payments.find(
      (payment) => payment.method === "upi",
    );

    if (upiPayment) {
      upiPayment.amount = roundMoney(
        Number(upiPayment.amount || 0) + dueNow,
      );
    } else {
      payments.push({ method: "upi", amount: dueNow, at: new Date().toISOString() });
    }
  }

  const statusConfig = resolveOrderStatusSettings(tenant);
  const statusRule = resolveStatusOnPayment({
    statusOnPayment: resolveStatusOnPaymentSetting(tenant, statusConfig),
    mode: order.mode,
    currentStatus: order.status,
    statusConfig,
    kind: kindForMode(order.mode),
  });

  const sets = [
    '"paymentType" = $2',
    '"paymentStatus" = $3',
    '"paymentSource" = $4',
    '"paymentAmount" = $5::double precision',
    '"payments" = $6::jsonb',
  ];

  const params = [
    order.id,
    "upi",
    "paid",
    "external",
    paymentAmount,
    JSON.stringify(payments),
  ];

  let nextParam = 7;

  if (statusRule.status) {
    sets.push(`status = $${nextParam}`);
    params.push(statusRule.status);
    nextParam += 1;
  }

  params.push(order.tenantId);

  await getDb().query(
    `
      UPDATE orders
      SET ${sets.join(", ")}
      WHERE id = $1
        AND "tenantId" = $${nextParam}
    `,
    params,
  );

  return {
    paymentType: "upi",
    paymentStatus: "paid",
    paymentSource: "external",
    paymentAmount,
    payments,
    orderStatus: statusRule.status || order.status,
    statusSkipped: statusRule.skipped,
  };
}
