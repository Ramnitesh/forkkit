/*
 * Per-tenant payment settings.
 *
 * Stored on `tenants.paymentSettings` (jsonb) and normalized on every write
 * and read so a half-formed value from an older client can never widen what
 * the storefront offers. The storefront reads the same resolver to decide
 * which payment options to show at checkout.
 *
 * Shape today:
 *   {
 *     cod: { enabled, note },
 *     upi: { enabled, id, name, qr },
 *     online: { enabled },
 *     invoiceMessage: string
 *   }
 *
 *   - cod.enabled:      offer "Cash on delivery" at checkout.
 *   - cod.note:         short line shown above the COD option at checkout.
 *   - upi.enabled:      show "Pay Now" on unpaid orders (UPI ID required).
 *   - upi.id:           the business UPI address, e.g. name@bank.
 *   - upi.name:         payee name shown in the UPI app (optional).
 *   - upi.qr:           image URL of the business's own UPI QR (optional).
 *                       The checkout always offers BOTH this image and the
 *                       generated upi:// QR, swipeable left/right; the order
 *                       total only decides which one comes first - the
 *                       upload above QR_SCAN_MINIMUM, the generated one
 *                       below it. No configuration involved.
 *   - online.enabled:   open secure online payment as soon as Order Now
 *                       creates an order, and offer Pay Again if it is not
 *                       completed.
 *   - online.connected: the business saved its own Cashfree keys. Written
 *                       only by lib/payments/tenant-cashfree.js, never from
 *                       the settings form. Payment settles to that account.
 *   - invoiceMessage:   WhatsApp message template used when sending an invoice
 *                       from POS. Supports {customerName}, {invoiceNumber},
 *                       {total}, {invoiceLink}.
 *
 * Everything is optional; an absent/legacy value resolves to the defaults.
 */

import { payableTotal } from "./points-value.js";
import { getOrderPaymentState } from "./order-payment-state.js";

export const DEFAULT_INVOICE_WHATSAPP_MESSAGE =
  "Hi {customerName}, thank you for your payment! Here is your invoice {invoiceNumber} for {total}: {invoiceLink}";

/*
 * Orders strictly above this total show the uploaded business UPI QR FIRST,
 * with the generated one behind it; at or below it the generated QR leads.
 * Fixed by product decision - kept here (rather than inline in the checkout
 * page) so the settings copy and the ordering hang off one number. It never
 * hides a QR: both are always offered when both exist.
 */
export const QR_SCAN_MINIMUM = 2000;

export const DEFAULT_PAYMENT_SETTINGS = {
  cod: { enabled: false, note: "" },
  upi: { enabled: false, id: "", name: "", qr: "" },
  online: { enabled: false, connected: false },
  invoiceMessage: DEFAULT_INVOICE_WHATSAPP_MESSAGE,
};

const MAX_NOTE = 240;
const MAX_INVOICE_MESSAGE = 2000;
const MAX_UPI_ID = 120;
const MAX_UPI_NAME = 80;
const MAX_UPI_QR = 500;

/** A UPI address is `local-part@host` (e.g. 9876543210@okhdfcbank). */
export function isValidUpiId(value) {
  return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(
    String(value || "").trim(),
  );
}

/**
 * Clamp an arbitrary stored/requested value into the canonical shape.
 * Idempotent: normalizing a normalized value returns the same value.
 */
export function normalizePaymentSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  const codRaw =
    raw.cod && typeof raw.cod === "object" && !Array.isArray(raw.cod)
      ? raw.cod
      : {};

  const upiRaw =
    raw.upi && typeof raw.upi === "object" && !Array.isArray(raw.upi)
      ? raw.upi
      : {};

  const onlineRaw =
    raw.online && typeof raw.online === "object" && !Array.isArray(raw.online)
      ? raw.online
      : {};

  /*
   * Accept both the nested shape and a legacy flat `codEnabled` / `codNote`
   * so a value written before this helper existed still reads correctly.
   */
  const enabled = Boolean(codRaw.enabled ?? raw.codEnabled);

  /*
   * Do not trim while typing: a trailing space is removed on the next render
   * and the customer message can never get a space between words. Only a
   * whitespace-only value is cleared; real text keeps its spacing exactly as
   * the owner typed it.
   */
  const noteRaw = String(codRaw.note ?? raw.codNote ?? "").slice(0, MAX_NOTE);
  const note = noteRaw.trim() ? noteRaw : "";

  const upiId = String(upiRaw.id ?? raw.upiId ?? "")
    .trim()
    .slice(0, MAX_UPI_ID);

  const upiName = String(upiRaw.name ?? raw.upiName ?? "")
    .trim()
    .slice(0, MAX_UPI_NAME);

  /*
   * The uploaded QR is an image URL, so only the surrounding whitespace is
   * trimmed - a pasted link must keep every other character intact to load.
   */
  const upiQr = String(upiRaw.qr ?? raw.upiQr ?? "")
    .trim()
    .slice(0, MAX_UPI_QR);

  /*
   * Keep the switch state as the business left it, even before a UPI ID has
   * been typed - otherwise toggling it on with an empty field snaps straight
   * back off and the ID input never appears. Save-time validation requires a
   * valid ID, and buildUpiPaymentLink() refuses to emit a link for an invalid
   * one, so no Pay Now button can reach a customer without a usable address.
   */
  const upiEnabled = Boolean(upiRaw.enabled ?? raw.upiEnabled);

  const onlineEnabled = Boolean(onlineRaw.enabled ?? raw.onlineEnabled);

  const invoiceMessageRaw = String(
    raw.invoiceMessage ?? raw.whatsappInvoiceMessage ?? "",
  ).slice(0, MAX_INVOICE_MESSAGE);

  return {
    cod: { enabled, note },
    upi: {
      enabled: upiEnabled,
      id: upiId,
      name: upiName,
      qr: upiQr,
    },
    online: {
      enabled: onlineEnabled,
      connected: Boolean(onlineRaw.connected),
    },
    /* Same reason as the COD note: keep spaces/newlines the owner is typing. */
    invoiceMessage: invoiceMessageRaw.trim()
      ? invoiceMessageRaw
      : DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  };
}

/** Resolve the effective payment settings for a tenant row/object. */
export function resolvePaymentSettings(tenant) {
  return normalizePaymentSettings(tenant?.paymentSettings);
}

/** Whether this tenant offers Cash on Delivery at checkout. */
export function isCodEnabled(tenant) {
  return resolvePaymentSettings(tenant).cod.enabled;
}

/** Whether this tenant can collect UPI payments after an order is placed. */
export function isUpiEnabled(tenant) {
  return resolvePaymentSettings(tenant).upi.enabled;
}

/**
 * Whether Order Now may open payment for this tenant.
 *
 * Payment always uses the store's own UPI details, so the online toggle only
 * takes effect once UPI is enabled with a usable ID. This keeps a stale/old
 * "online payment" flag from opening a gateway the merchant never configured
 * for this store.
 */
export function isOnlinePaymentEnabled(tenant) {
  const settings = resolvePaymentSettings(tenant);

  if (isCashfreeActive(tenant)) return true;

  return (
    settings.online.enabled &&
    settings.upi.enabled &&
    isValidUpiId(settings.upi.id)
  );
}

/**
 * Whether customers pay through the business's own Cashfree account. This
 * wins over the store's UPI ID: the customer pays once, online, and the
 * payment is confirmed automatically.
 */
export function isCashfreeActive(tenant) {
  const { online } = resolvePaymentSettings(tenant);

  return online.enabled && online.connected;
}

/**
 * The amount still owed on an order, after wallet/membership credits and any
 * payment already collected. Shared by the UPI and hosted-checkout Pay Now
 * buttons so neither can ask for more than the other.
 */
export function getOrderAmountDue(order) {
  if (!order) return 0;

  const total = payableTotal(order);
  const paid = Math.max(0, Number(order.paymentAmount || 0));
  const wallet = Math.max(0, Number(order.walletApplied || 0));
  const membershipWallet = Math.max(0, Number(order.membershipWalletPaid || 0));

  return Math.round((total - paid - wallet - membershipWallet) * 100) / 100;
}

/** Whether a hosted checkout can still collect money for this order. */
export function canPayOnline(tenant, order) {
  if (!isCashfreeActive(tenant) || !order) return false;

  const state = getOrderPaymentState(order);

  if (
    ["paid", "refunded", "nothing"].includes(state.key) ||
    String(order.status || "").toLowerCase() === "cancelled"
  ) {
    return false;
  }

  return getOrderAmountDue(order) > 0;
}

/**
 * Deep link understood by UPI apps. Includes only UPI ID and amount.
 */
export function buildUpiPaymentLink(upi, amount) {
  const id = String(upi?.id || "").trim();
  const value = Math.round(Number(amount) * 100) / 100;

  if (!isValidUpiId(id) || !(value > 0)) return null;

  const params = [
    ["pa", id],
    ["am", value.toFixed(2)],
    ["cu", "INR"],
  ].filter(([, part]) => part);

  return `upi://pay?${params
    .map(
      ([key, part]) =>
        `${key}=${encodeURIComponent(part).replace(/%40/gi, "@")}`,
    )
    .join("&")}`;
}

/**
 * Everything a Pay Now button needs for one order, or null when there is
 * nothing left to collect. Shared by the business orders list, the customer
 * order page and the public invoice so all three agree on the amount due.
 *
 * Wallet and membership credits reduce the amount due, but they do not hide
 * the button on their own - an order can be partly settled by a wallet and
 * still have a balance to pay by UPI.
 */
export function getUpiPaymentForOrder(tenant, order, options = {}) {
  const upi = resolvePaymentSettings(tenant).upi;

  if (!upi.enabled || !order) return null;

  const state = getOrderPaymentState(order);
  const allowRepay = options.allowRepay === true;

  if (
    !allowRepay &&
    (["paid", "refunded", "nothing"].includes(state.key) ||
      String(order.status || "").toLowerCase() === "cancelled")
  ) {
    return null;
  }

  if (String(order.status || "").toLowerCase() === "cancelled") {
    return null;
  }

  const total = payableTotal(order);
  const paid = Math.max(0, Number(order.paymentAmount || 0));
  const wallet = Math.max(0, Number(order.walletApplied || 0));
  const membershipWallet = Math.max(0, Number(order.membershipWalletPaid || 0));

  const due =
    Math.round((total - paid - wallet - membershipWallet) * 100) / 100;
  const amount = due > 0 ? due : allowRepay ? Math.round(total * 100) / 100 : 0;

  if (!(amount > 0)) return null;

  const link = buildUpiPaymentLink(upi, amount);

  if (!link) return null;

  return { id: upi.id, name: upi.name, amount, link };
}

/**
 * The uploaded business UPI QR for one order, or null when there is nothing
 * to show (no upload, or nothing left to pay on a cancelled/settled order).
 *
 * Always offered NEXT TO the generated upi:// QR - never instead of it - so
 * there is deliberately no amount gate here. The total only decides which of
 * the two the customer sees first; see uploadedQrFirst().
 */
export function getCheckoutQrImage(tenant, order) {
  if (!order) return null;

  const url = resolvePaymentSettings(tenant).upi.qr;

  if (!url) return null;

  if (String(order.status || "").trim().toLowerCase() === "cancelled") {
    return null;
  }

  const amount = getOrderAmountDue(order);

  if (!(amount > 0)) return null;

  return { url, amount };
}

/**
 * Ordering rule for the two checkout QRs: the merchant's own uploaded image
 * leads on orders strictly above QR_SCAN_MINIMUM (larger bills are where a
 * customer is most likely to pull out a phone and scan), the generated
 * upi:// QR leads at or below it.
 */
export function uploadedQrFirst(order) {
  return Number(order?.total || 0) > QR_SCAN_MINIMUM;
}

export function formatInvoiceWhatsAppMessage(template, vars = {}) {
  const values = {
    customerName: vars.customerName || "Customer",
    invoiceNumber: vars.invoiceNumber || "Invoice",
    total: vars.total || "",
    invoiceLink: vars.invoiceLink || vars.link || "",
  };

  let message = String(template || DEFAULT_INVOICE_WHATSAPP_MESSAGE);

  message = message
    .replace(/\{customerName\}|\{name\}/g, values.customerName)
    .replace(/\{invoiceNumber\}|\{invoice\}/g, values.invoiceNumber)
    .replace(/\{total\}|\{amount\}/g, values.total)
    .replace(/\{invoiceLink\}|\{link\}|\{url\}/g, values.invoiceLink);

  if (values.invoiceLink && !message.includes(values.invoiceLink)) {
    message = `${message}\n${values.invoiceLink}`;
  }

  return message.trim();
}
