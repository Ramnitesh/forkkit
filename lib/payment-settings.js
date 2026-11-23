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
 *     upi: { enabled, id, name },
 *     invoiceMessage: string
 *   }
 *
 *   - cod.enabled:      offer "Cash on delivery" at checkout.
 *   - cod.note:         short line shown above the COD option at checkout.
 *   - upi.enabled:      show "Pay Now" on unpaid orders (UPI ID required).
 *   - upi.id:           the business UPI address, e.g. name@bank.
 *   - upi.name:         payee name shown in the UPI app (optional).
 *   - invoiceMessage:   WhatsApp message template used when sending an invoice
 *                       from POS. Supports {customerName}, {invoiceNumber},
 *                       {total}, {invoiceLink}.
 *
 * Everything is optional; an absent/legacy value resolves to the defaults.
 */

import { getOrderPaymentState } from "@/lib/order-payment-state";

export const DEFAULT_INVOICE_WHATSAPP_MESSAGE =
  "Hi {customerName}, thank you for your payment! Here is your invoice {invoiceNumber} for {total}: {invoiceLink}";

export const DEFAULT_PAYMENT_SETTINGS = {
  cod: { enabled: false, note: "" },
  upi: { enabled: false, id: "", name: "" },
  invoiceMessage: DEFAULT_INVOICE_WHATSAPP_MESSAGE,
};

const MAX_NOTE = 240;
const MAX_INVOICE_MESSAGE = 2000;
const MAX_UPI_ID = 120;
const MAX_UPI_NAME = 80;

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

  /*
   * Accept both the nested shape and a legacy flat `codEnabled` / `codNote`
   * so a value written before this helper existed still reads correctly.
   */
  const enabled = Boolean(codRaw.enabled ?? raw.codEnabled);

  const note = String(codRaw.note ?? raw.codNote ?? "")
    .trim()
    .slice(0, MAX_NOTE);

  const upiId = String(upiRaw.id ?? raw.upiId ?? "")
    .trim()
    .slice(0, MAX_UPI_ID);

  const upiName = String(upiRaw.name ?? raw.upiName ?? "")
    .trim()
    .slice(0, MAX_UPI_NAME);

  /*
   * Keep the switch state as the business left it, even before a UPI ID has
   * been typed - otherwise toggling it on with an empty field snaps straight
   * back off and the ID input never appears. Save-time validation requires a
   * valid ID, and buildUpiPaymentLink() refuses to emit a link for an invalid
   * one, so no Pay Now button can reach a customer without a usable address.
   */
  const upiEnabled = Boolean(upiRaw.enabled ?? raw.upiEnabled);

  const invoiceMessage = String(
    raw.invoiceMessage ?? raw.whatsappInvoiceMessage ?? "",
  ).slice(0, MAX_INVOICE_MESSAGE);

  return {
    cod: { enabled, note },
    upi: { enabled: upiEnabled, id: upiId, name: upiName },
    invoiceMessage: invoiceMessage.trim()
      ? invoiceMessage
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
 * Deep link understood by UPI apps. Contains the payee, amount and a short
 * order note so the customer does not have to type anything on a phone.
 */
export function buildUpiPaymentLink(upi, amount, note = "") {
  const id = String(upi?.id || "").trim();
  const value = Math.round(Number(amount) * 100) / 100;

  if (!isValidUpiId(id) || !(value > 0)) return null;

  const params = [
    ["pa", id],
    ["pn", String(upi?.name || "").trim().slice(0, MAX_UPI_NAME)],
    ["am", value.toFixed(2)],
    ["cu", "INR"],
    ["tn", String(note || "").trim().slice(0, 80)],
  ].filter(([, part]) => part);

  return `upi://pay?${params
    .map(([key, part]) => `${key}=${encodeURIComponent(part)}`)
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

  if (
    ["paid", "refunded", "nothing"].includes(state.key) ||
    String(order.status || "").toLowerCase() === "cancelled"
  ) {
    return null;
  }

  const total = Math.max(0, Number(order.total || 0));
  const paid = Math.max(0, Number(order.paymentAmount || 0));
  const wallet = Math.max(0, Number(order.walletApplied || 0));
  const membershipWallet = Math.max(
    0,
    Number(order.membershipWalletPaid || 0),
  );

  const amount =
    Math.round((total - paid - wallet - membershipWallet) * 100) / 100;

  if (!(amount > 0)) return null;

  const note = String(
    options.note || `Order ${String(order.id || "").slice(0, 8).toUpperCase()}`,
  )
    .trim()
    .slice(0, 80);

  const link = buildUpiPaymentLink(upi, amount, note);

  if (!link) return null;

  return { ...upi, amount, note, link };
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
