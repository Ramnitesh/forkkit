/*
 * Minimal, dependency-free ESC/POS thermal receipt encoder.
 *
 * buildReceiptBytes({ invoice, tenant }, { url, cols }) returns the raw
 * byte sequence to send to an ESC/POS printer (80mm / 48 columns by
 * default - set cols: 32 for 58mm printers).
 *
 * Everything is transliterated to ASCII because most thermal printer
 * firmware cannot render ₹ or other unicode symbols.
 */

import { isServiceTemplate } from "../catalog/product-types.js";
import { formatOrderItemOptions } from "@/lib/catalog/product-options";
import { getOrderPaymentState } from "@/lib/payments/order-payment-state";
import { billableItems } from "../orders/order-items.js";
import { isLegacyTaxedInvoice } from "../orders/gst/doc-type.js";
import {
  buyerIdentityRows,
  footerNoteLines,
  gstSummary,
  draftBillTitle,
  invoiceTitle,
  sellerIdentityLines,
  signatoryLines,
  totalInWords,
} from "./invoice-gst-layout.js";

export const COLS_80MM = 48;
export const COLS_58MM = 32;

const TRANSLIT = {
  "₹": "Rs.",
  "–": "-",
  "-": "-",
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "…": "...",
  "•": "-",
  "×": "x",
  "©": "(c)",
  "®": "(r)",
  "™": "tm",
  " ": " ",
};

function ascii(value) {
  let out = "";

  for (const ch of String(value ?? "")) {
    if (TRANSLIT[ch]) {
      out += TRANSLIT[ch];
      continue;
    }

    const code = ch.charCodeAt(0);
    out += code >= 32 && code <= 126 ? ch : " ";
  }

  return out;
}

/* Normalize payment status for thermal printer display. */
function getPaymentStatus(order) {
  /* A bill on the customer's account reads "OUTSTANDING" / "PART PAID". */
  const account = getOrderPaymentState(order);
  if (account.tone) return account.label.toUpperCase();

  const status = String(order.paymentStatus || "")
    .toLowerCase()
    .trim();

  if (!status) return "";

  if (status === "partial" || status === "partially_paid") {
    return "PARTIAL";
  }

  return status.toUpperCase();
}

function wrap(text, width) {
  const source = ascii(text).trim();
  if (!source) return [""];
  if (width < 8) width = 8;

  const lines = [];

  for (const paragraph of source.split(/\s+/).reduce((acc, word) => {
    if (!acc.length) return [word];
    const last = acc[acc.length - 1];
    if (last.length + 1 + word.length <= width)
      acc[acc.length - 1] = `${last} ${word}`;
    else acc.push(word);
    return acc;
  }, [])) {
    if (paragraph.length <= width) {
      lines.push(paragraph);
      continue;
    }

    let rest = paragraph;
    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    lines.push(rest);
  }

  return lines;
}

const inr = (n) => `₹ ${Number(n || 0).toLocaleString("en-IN")}`;

const itemOptionText = (item) =>
  formatOrderItemOptions(item, { includePrices: true }).join(" · ");

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "-";

/*
 * Does the stored schedule carry a clock time, or only a date?
 *
 * `scheduledAt` is a text column: most writers store a full instant, but a
 * date-only value ("2026-12-10") parses to UTC midnight, which renders as a
 * bogus local hour once a timezone is applied. Shared by both receipts so
 * they agree on when a time is actually known.
 */
export function scheduleHasTime(value) {
  return /\b\d{1,2}:\d{2}/.test(String(value || ""));
}

/*
 * Delivery address, shared by the HTML and thermal receipts.
 *
 * The register and the web checkout both store it on the customer record
 * (`customer.address`) - only older records carry a top-level
 * `deliveryAddress`, and the directory can hand back a structured object.
 */
export function getDeliveryAddress(order = {}) {
  const address =
    order.deliveryAddress || order.customer?.address || order.address;

  if (!address) return "";

  if (typeof address === "string") return address.trim();

  return [
    address.name,
    address.addressLine1 || address.addressLine,
    address.addressLine2,
    address.landmark,
    address.city,
    address.state,
    address.pincode || address.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
}

export function buildReceiptBytes(payload = {}, options = {}) {
  const { invoice = {}, tenant = {} } = payload;
  const cols = options.cols || COLS_80MM;
  const url = options.url || "";

  const bytes = [];
  const push = (...values) => bytes.push(...values);
  const esc = (...values) => push(0x1b, ...values);
  const gs = (...values) => push(0x1d, ...values);

  const text = (value) => {
    const data = ascii(value);
    for (let i = 0; i < data.length; i += 1) bytes.push(data.charCodeAt(i));
  };

  const crlf = () => push(0x0d, 0x0a);
  const line = (value = "") => {
    text(value);
    crlf();
  };
  const lines = (value, width = cols) => wrap(value, width).forEach(line);
  const align = (n) => esc(0x61, n);
  const center = () => align(1);
  const left = () => align(0);
  const bold = (on) => esc(0x45, on ? 1 : 0);
  const size = (n) => gs(0x21, n);
  const separator = () => line("-".repeat(cols));
  const blank = () => crlf();
  const feed = (n) => esc(0x64, n);

  const row = (leftText, rightText) => {
    const l = ascii(leftText);
    const r = ascii(rightText);

    if (l.length + r.length + 1 > cols) {
      text(l.slice(0, Math.max(0, cols - r.length - 1)));
      text(" ");
      text(r);
    } else {
      text(l);
      text(" ".repeat(cols - l.length - r.length));
      text(r);
    }
    crlf();
  };

  const printQr = (data) => {
    const content = ascii(data);
    const storeLength = content.length + 3;

    gs(0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00); // model 2
    gs(0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06); // module size 6
    gs(0x28, 0x6b, 0x04, 0x00, 0x31, 0x45, 0x31); // error level M
    gs(
      0x28,
      0x6b,
      storeLength & 0xff,
      (storeLength >> 8) & 0xff,
      0x31,
      0x50,
      0x30,
      ...content.split("").map((ch) => ch.charCodeAt(0)),
    );
    gs(0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30); // print
  };

  const printBarcode = (value) => {
    const content = ascii(String(value || "").toUpperCase()).replace(
      /[^0-9A-Z\-. $/+%]/g,
      "",
    );
    if (!content) return;

    gs(0x68, 0x50); // height 80
    gs(0x77, 0x02); // width 2
    gs(
      0x4b,
      0x45,
      content.length,
      ...content.split("").map((ch) => ch.charCodeAt(0)),
    );
  };

  /* ---- header ---- */

  esc(0x40); // init
  center();
  bold(true);
  size(0x11); // double width + height
  lines(tenant.name || "Invoice", Math.floor(cols / 2));
  size(0x00);
  bold(false);

  if (tenant.address) lines(tenant.address, cols - 2);
  if (tenant.tagline) lines(tenant.tagline, cols - 2);
  if (tenant.phone) line(`Ph: ${tenant.phone}`);
  if (tenant.whatsappNumber && tenant.whatsappNumber !== tenant.phone) {
    line(`WA: ${tenant.whatsappNumber}`);
  }

  sellerIdentityLines(invoice).forEach((value) => line(value));

  blank();
  bold(true);
  line(invoiceTitle(invoice).toUpperCase());
  bold(false);
  separator();

  /* ---- invoice meta ---- */

  left();
  row("NO:", invoice.number || "-");
  row("DATE:", formatDateTime(invoice.issuedAt));
  if (invoice.status === "cancelled") row("STATUS:", "CANCELLED");
  if (!isServiceTemplate(tenant.template)) {
    row(
      "TYPE:",
      String(invoice.mode || "order")
        .replaceAll("_", " ")
        .toUpperCase(),
    );
  }

  if (invoice.customer?.name)
    row("CUSTOMER:", ascii(invoice.customer.name).slice(0, cols - 10));
  if (invoice.customer?.phone) row("PHONE:", invoice.customer.phone);
  buyerIdentityRows(invoice).forEach(([label, value]) => row(label, value));

  separator();

  /* ---- items ---- */

  for (const item of billableItems(invoice.items)) {
    lines(item.name, cols);
    if (itemOptionText(item)) lines(`  ${itemOptionText(item)}`, cols - 2);

    const qty = Number(item.qty || 0);
    const unitPrice = Number(item.unitPrice || 0);

    row(`  ${qty} x ${inr(unitPrice)}`, inr(unitPrice * qty));
  }

  blank();
  separator();

  /* ---- totals ---- */

  const itemCount = (invoice.items || []).length;
  const itemQuantity = (invoice.items || []).reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  row(`SUBTOTAL (${itemQuantity} QTY)`, inr(invoice.subtotal));
  if (Number(invoice.deliveryFee) > 0)
    row("DELIVERY:", inr(invoice.deliveryFee));
  if (Number(invoice.discount) > 0)
    row("DISCOUNT:", `-${inr(invoice.discount)}`);
  if (Number(invoice.membershipDiscount) > 0) {
    row("MEMBERSHIP:", `-${inr(invoice.membershipDiscount)}`);
  }
  if (Number(invoice.manualDiscount) > 0) {
    row("MANUAL DISCOUNT:", `-${inr(invoice.manualDiscount)}`);
  }
  if (isLegacyTaxedInvoice(invoice)) {
    row(`GST (${Number(invoice.taxRate || 0)}%):`, inr(invoice.taxAmount));
  }

  const gst = gstSummary(invoice);

  if (gst.rows.length) {
    separator();
    gst.rows.forEach(([label, value]) => row(label, inr(value)));
    if (gst.included) line("GST is included in the amounts above");
  }

  separator();

  bold(true);
  size(0x11);
  const total = `${invoice.docType === "credit_note" ? "REFUND" : "TOTAL"}  ${inr(invoice.total)}`;
  wrap(total, Math.floor(cols / 2)).forEach((l) => {
    text(l);
    crlf();
  });
  size(0x00);
  bold(false);

  /* ---- rate-wise GST table ---- */

  if (gst.table.length) {
    const money = Math.floor((cols - 13) / 2);

    separator();
    line(`${"HSN/SAC".padEnd(8)}${"Rate".padStart(5)}${"Taxable".padStart(money)}${"Tax".padStart(cols - 13 - money)}`);
    for (const part of gst.table) {
      line(
        `${String(part.hsnSac).slice(0, 8).padEnd(8)}${`${part.rate}%`.padStart(5)}${part.taxable.toFixed(2).padStart(money)}${part.tax.toFixed(2).padStart(cols - 13 - money)}`,
      );
    }
  }

  const inWords = totalInWords(invoice);

  if (inWords) {
    separator();
    lines(inWords, cols);
  }

  const payments = Array.isArray(invoice.payments) ? invoice.payments : [];

  for (const payment of payments) {
    row(String(payment.method || "paid").toUpperCase(), inr(payment.amount));
  }

  if (payments.some((payment) => payment.method === "cash")) {
    const tendered = payments.reduce(
      (sum, payment) => sum + Number(payment.tendered || 0),
      0,
    );
    const change = payments.reduce(
      (sum, payment) => sum + Number(payment.change || 0),
      0,
    );

    if (tendered > 0) row("TENDERED:", inr(tendered));
    if (change > 0) row("CHANGE:", inr(change));
  }

  separator();

  /* ---- verification ---- */

  if (url) {
    center();
    printQr(url);
    blank();
    lines("Scan to open this invoice", cols - 4);
    blank();
  }

  printBarcode(invoice.number);
  blank();
  line(`* ${invoice.number} *`);
  blank();

  center();
  bold(true);
  lines(`Thank you for choosing ${tenant.name || "us"}! Have a great day!`, Math.floor(cols / 2));
  bold(false);
  blank();
  footerNoteLines(invoice).forEach((value) => lines(value, cols - 2));
  signatoryLines(invoice).forEach((value) => line(value));
  blank();
  lines(`*** COMPUTER GENERATED ${invoiceTitle(invoice).toUpperCase()} ***`, Math.floor(cols / 2));
  lines("NO PHYSICAL SIGNATURE REQUIRED", Math.floor(cols / 2));
  blank();
  lines(`Printed: ${formatDateTime(new Date())}`, cols - 2);

  blank();
  feed(4);
  gs(0x56, 0x01); // partial cut (ignored when the printer has no cutter)
  push(0x0a);

  return Uint8Array.from(bytes);
}

function writer(cols = COLS_80MM) {
  const bytes = [];
  const push = (...values) => bytes.push(...values);
  const esc = (...values) => push(0x1b, ...values);
  const gs = (...values) => push(0x1d, ...values);
  const text = (value) => {
    const data = ascii(value);
    for (let i = 0; i < data.length; i += 1) bytes.push(data.charCodeAt(i));
  };
  const crlf = () => push(0x0d, 0x0a);
  const line = (value = "") => {
    text(value);
    crlf();
  };
  const lines = (value, width = cols) => wrap(value, width).forEach(line);
  const center = () => esc(0x61, 1);
  const left = () => esc(0x61, 0);
  const bold = (on) => esc(0x45, on ? 1 : 0);
  const size = (n) => gs(0x21, n);
  const separator = () => line("-".repeat(cols));
  const blank = () => crlf();
  const row = (leftText, rightText) => {
    const l = ascii(leftText);
    const r = ascii(rightText);

    if (l.length + r.length + 1 > cols) {
      text(l.slice(0, Math.max(0, cols - r.length - 1)));
      text(" ");
      text(r);
    } else {
      text(l);
      text(" ".repeat(cols - l.length - r.length));
      text(r);
    }
    crlf();
  };

  return {
    bytes,
    push,
    esc,
    gs,
    text,
    line,
    lines,
    center,
    left,
    bold,
    size,
    separator,
    blank,
    row,
  };
}

export function buildKotBytes(payload = {}, options = {}) {
  const { order = {}, tenant = {} } = payload;
  const cols = options.cols || COLS_80MM;
  const w = writer(cols);

  w.esc(0x40);
  w.center();
  w.bold(true);
  w.size(0x11);
  w.lines(tenant.name || "Kitchen Order", Math.floor(cols / 2));
  w.size(0x00);
  w.bold(false);
  w.blank();

  w.size(0x22);
  w.lines(`TOKEN ${order.token || "-"}`, Math.floor(cols / 3));
  w.size(0x00);
  w.blank();

  w.left();
  w.row("DATE:", formatDateTime(new Date()));
  if (!isServiceTemplate(tenant.template)) w.row("MODE:", String(order.mode || "pickup").toUpperCase());
  if (order.customer?.name) w.row("CUSTOMER:", order.customer.name);
  w.separator();

  w.bold(true);
  for (const item of order.items || []) {
    w.lines(`${Number(item.qty || 1)} x ${item.name || "Item"}`, cols);
    if (itemOptionText(item)) w.lines(`  ${itemOptionText(item)}`, cols - 2);
    if (item.notes) w.lines(`  ${item.notes}`, cols - 2);
  }
  w.bold(false);
  w.separator();

  if (order.notes) {
    w.lines(`NOTE: ${order.notes}`, cols);
    w.separator();
  }

  w.blank();
  w.center();
  w.lines(`Printed: ${formatDateTime(new Date())}`, cols - 2);
  w.blank();
  w.esc(0x64, 3);
  w.gs(0x56, 0x01);
  w.push(0x0a);

  return Uint8Array.from(w.bytes);
}

export function buildOrderBillBytes(payload = {}, options = {}) {
  const { order = {}, tenant = {} } = payload;
  const cols = options.cols || COLS_80MM;
  const w = writer(cols);

  w.esc(0x40);
  w.center();
  w.bold(true);
  w.size(0x11);
  w.lines(tenant.name || "Bill", Math.floor(cols / 2));
  w.size(0x00);
  w.bold(false);
  if (tenant.address) w.lines(tenant.address, cols - 2);
  if (tenant.phone) w.line(`Ph: ${tenant.phone}`);
  /* tenant.seller: GSTIN, PAN and licences, added by the caller when known. */
  sellerIdentityLines({ seller: tenant.seller }).forEach((value) => w.line(value));
  w.blank();
  w.bold(true);
  w.line(draftBillTitle(order).toUpperCase());
  w.bold(false);
  w.separator();

  w.left();
  w.row("BILL:", order.token || order.id?.slice(0, 8) || "-");
  w.row("DATE:", formatDateTime(new Date()));
  if (!isServiceTemplate(tenant.template)) {
    w.row(
      "TYPE:",
      String(order.mode || "order")
        .replaceAll("_", " ")
        .toUpperCase(),
    );
  }
  if (order.customer?.name) w.row("CUSTOMER:", order.customer.name);
  if (order.customer?.phone) w.row("PHONE:", order.customer.phone);
  if (order.buyerGstin) w.row("BUYER GSTIN:", order.buyerGstin);
  const deliveryMode = String(order.mode || "").toLowerCase() === "delivery";
  const deliveryAddress = getDeliveryAddress(order);
  if (deliveryMode && deliveryAddress) {
    /* Label first, then wrap: addresses are far longer than one row. */
    w.line("DELIVERY ADDRESS:");
    w.lines(deliveryAddress, cols);
    w.blank();
  }

  /* Schedule date and time. */
  const scheduledDateTime =
    order.scheduledDate ||
    order.deliveryDate ||
    order.bookingDate ||
    order.scheduledAt ||
    order.deliveryScheduledAt;
  const scheduledTime =
    order.scheduledTime || order.deliveryTime || order.bookingTime;

  if (scheduledDateTime || scheduledTime) {
    const raw = String(scheduledDateTime || "");
    const parsed = raw ? new Date(raw) : null;
    const valid = parsed && !Number.isNaN(parsed.getTime());

    const formattedDate = valid
      ? parsed.toLocaleString(
          "en-IN",
          /* Date-only slots print the date alone, never a shifted hour. */
          scheduleHasTime(raw)
            ? { dateStyle: "short", timeStyle: "short" }
            : { dateStyle: "short" },
        )
      : raw;

    const formattedTime = scheduledTime || "";
    w.row("SCHEDULED FOR:", `${formattedDate} ${formattedTime}`.trim());
  }
  w.separator();

  for (const item of billableItems(order.items)) {
    w.lines(item.name || "Item", cols);
    if (itemOptionText(item)) w.lines(`  ${itemOptionText(item)}`, cols - 2);
    const qty = Number(item.qty || 1);
    const price = Number(item.unitPrice || 0);
    w.row(`  ${qty} x ${inr(price)}`, inr(price * qty));
    if (item.notes) w.lines(`  ${item.notes}`, cols - 2);
  }

  const specialInstructions =
    order.specialInstructions ||
    order.specialInstruction ||
    order.customerInstructions ||
    order.notes ||
    "";
  if (specialInstructions) {
    w.lines(`SPECIAL INSTRUCTIONS: ${specialInstructions}`, cols);
    w.separator();
  } else {
    w.separator();
  }
  w.row("SUBTOTAL:", inr(order.subtotal));
  if (Number(order.deliveryFee) > 0) w.row("DELIVERY:", inr(order.deliveryFee));
  if (Number(order.membershipDiscount) > 0) {
    w.row("MEMBERSHIP:", `-${inr(order.membershipDiscount)}`);
  }
  if (Number(order.manualDiscount) > 0) {
    w.row("DISCOUNT:", `-${inr(order.manualDiscount)}`);
  }
  if (Number(order.taxAmount) > 0) {
    w.row(`GST (${Number(order.taxRate || 0)}%):`, inr(order.taxAmount));
  }
  w.separator();

  w.bold(true);
  w.size(0x11);
  wrap(`TOTAL  ${inr(order.total)}`, Math.floor(cols / 2)).forEach(
    (lineValue) => {
      w.text(lineValue);
      w.push(0x0d, 0x0a);
    },
  );
  w.size(0x00);
  w.bold(false);
  w.separator();

  const payments = Array.isArray(order.payments) ? order.payments : [];
  for (const payment of payments) {
    w.row(
      payment.method === "outstanding"
        ? "ON ACCOUNT"
        : String(payment.method || "paid").toUpperCase(),
      inr(payment.amount),
    );
  }

  if (payments.some((payment) => payment.method === "cash")) {
    const tendered = payments.reduce(
      (sum, payment) => sum + Number(payment.tendered || 0),
      0,
    );
    const change = payments.reduce(
      (sum, payment) => sum + Number(payment.change || 0),
      0,
    );
    if (tendered > 0) w.row("TENDERED:", inr(tendered));
    if (change > 0) w.row("CHANGE:", inr(change));
  }

  const paymentStatus = getPaymentStatus(order);
  if (paymentStatus) {
    w.row("PAYMENT STATUS:", paymentStatus);
  }
  if (order.paymentSource) {
    w.row("PAYMENT SOURCE:", String(order.paymentSource).toUpperCase());
  }
  if (order.paymentType) {
    w.row("PAID BY:", String(order.paymentType).toUpperCase());
  }

  w.blank();
  w.center();
  w.lines("Thank you for choosing us! Have a great day!", Math.floor(cols / 2));
  w.blank();
  w.line(`Printed: ${formatDateTime(new Date())}`);
  w.blank();
  w.esc(0x64, 4);
  w.gs(0x56, 0x01);
  w.push(0x0a);

  return Uint8Array.from(w.bytes);
}

export function buildCashDrawerKickBytes() {
  return Uint8Array.from([0x1b, 0x40, 0x1b, 0x70, 0x00, 0x19, 0xfa]);
}
