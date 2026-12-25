/*
 * The A4 invoice: Tax Invoice, Bill of Supply, Receipt or Credit Note as a
 * PDF, from the same { invoice, tenant } payload the other layouts use.
 *
 *   buildInvoicePdf({ invoice, tenant }) -> Uint8Array
 *
 * What is printed comes from the shared GST layout (invoice-gst-layout.js), so
 * the page, the thermal receipt and this PDF cannot disagree.
 */

import { isServiceTemplate } from "../catalog/product-types.js";
import { billableItems } from "../orders/order-items.js";
import { isLegacyTaxedInvoice } from "../orders/gst/doc-type.js";
import { formatOrderItemOptions } from "@/lib/catalog/product-options";
import {
  buyerIdentityRows,
  footerNoteLines,
  gstSummary,
  invoiceTitle,
  sellerIdentityLines,
  signatoryLines,
  totalInWords,
} from "./invoice-gst-layout.js";
import { A4, PdfDocument, textWidth, wrapText } from "./pdf-writer.js";
import { qrRows, upiPayUri } from "./upi-qr.js";

const LEFT = 12;
const RIGHT = A4.width - 12;
const BOTTOM = A4.height - 16;
const GREY = 0.4;
const SHADE = 0.93;

/* "#1d4ed8" -> [r, g, b] in 0..1, or null for no accent colour. */
function rgbOf(hex) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ""));

  return match ? [1, 2, 3].map((i) => parseInt(match[i], 16) / 255) : null;
}

/* The colour blended with white: 0 = the colour, 1 = white. */
const lighten = (rgb, amount) => rgb.map((channel) => channel + (1 - channel) * amount);

const rupees = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const when = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "-";

/* "BUYER GSTIN:" -> "Buyer GSTIN", "TAXABLE VALUE:" -> "Taxable value" */
const sentence = (label) =>
  label
    .replace(/:$/, "")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\b(gstin|cgst|sgst|igst)\b/gi, (word) => word.toUpperCase());

const optionText = (item) => formatOrderItemOptions(item, { includePrices: true }).join(", ");

/* Column edges (mm) for the item table, with and without the GST columns. */
function columns(withTax) {
  return withTax
    ? { no: [LEFT, 7], item: [19, 80], hsn: [99, 20], qty: [119, 10], rate: [129, 22], gst: [151, 14], amount: [165, 33] }
    : { no: [LEFT, 7], item: [19, 109], qty: [128, 12], rate: [140, 28], amount: [168, 30] };
}

export function buildInvoicePdf({ invoice = {}, tenant = {}, images = {} } = {}) {
  const title = invoiceTitle(invoice);
  const seller = invoice.seller || {};
  const gst = gstSummary(invoice);
  const legacyTax = isLegacyTaxedInvoice(invoice);
  const withTax = gst.rows.length > 0;
  const cols = columns(withTax);

  const pdf = new PdfDocument({
    title: `${title} ${invoice.number || ""}`.trim(),
    author: seller.name || tenant.name || "",
  });

  /* Business colour: headings, the rule under the header, table head and total box. Black and white without one. */
  const accent = rgbOf(seller.accentColor);
  const ink = accent || 0;
  const shade = accent ? lighten(accent, 0.9) : SHADE;

  let y = 0;

  const newPage = (continued) => {
    pdf.addPage();

    if (continued) {
      pdf.text(LEFT, 14, `${title} ${invoice.number || ""} (continued)`, { size: 10, bold: true });
      pdf.line(LEFT, 17, RIGHT, 17, { gray: 0.7 });
      y = 22;
    }
  };

  const room = (needed) => {
    if (y + needed <= BOTTOM) return;

    newPage(true);
    drawTableHead();
  };

  /* ---- header ---- */

  newPage(false);

  const businessName = seller.name || tenant.name || "";

  /* The logo sits at the left and the business details move right of it. */
  const sx = images.logo ? LEFT + 30 : LEFT;

  pdf.image(LEFT, 9.5, 27, 16, images.logo);
  pdf.text(sx, 17, businessName, { size: 16, bold: true, gray: ink });
  y = 22;

  if (tenant.name && seller.name && tenant.name !== seller.name) {
    pdf.text(sx, y, `Trading as ${tenant.name}`, { size: 8, gray: GREY });
    y += 4;
  }

  for (const row of wrapText(seller.address || tenant.address || "", 100, 8.5)) {
    if (!row) continue;
    pdf.text(sx, y, row, { size: 8.5, gray: GREY });
    y += 3.8;
  }

  const contact = [tenant.phone && `Ph: ${tenant.phone}`, tenant.email].filter(Boolean).join("   ");

  if (contact) {
    pdf.text(sx, y, contact, { size: 8.5, gray: GREY });
    y += 3.8;
  }

  for (const row of sellerIdentityLines(invoice)) {
    pdf.text(sx, y, row, { size: 8.5, bold: row.startsWith("GSTIN") });
    y += 3.8;
  }

  /* Right: what this document is. */
  pdf.text(RIGHT, 17, title.toUpperCase(), { size: 17, bold: true, align: "right", gray: ink });
  pdf.text(RIGHT, 24, `No: ${invoice.number || "-"}`, { size: 10, bold: true, align: "right" });
  pdf.text(RIGHT, 29, `Date: ${when(invoice.issuedAt)}`, { size: 9, align: "right" });

  if (invoice.status === "cancelled") {
    pdf.rect(RIGHT - 28, 32, 28, 7, { stroke: true, width: 0.4 });
    pdf.text(RIGHT - 14, 37, "CANCELLED", { size: 9, bold: true, align: "center" });
  }

  y = Math.max(y, 42) + 2;
  pdf.line(LEFT, y, RIGHT, y, { width: 0.4, gray: ink });
  y += 6;

  /* ---- bill to / details ---- */

  const buyer = invoice.buyer || {};
  const customer = invoice.customer || {};
  const billTop = y;

  pdf.text(LEFT, y, "BILL TO", { size: 7.5, bold: true, gray: GREY });
  y += 4.5;
  pdf.text(LEFT, y, buyer.name || customer.name || "Customer", { size: 10.5, bold: true });
  y += 4.5;

  if (customer.phone) {
    pdf.text(LEFT, y, `Ph: ${customer.phone}`, { size: 8.5 });
    y += 3.8;
  }

  for (const row of wrapText(customer.address || "", 90, 8.5)) {
    if (!row) continue;
    pdf.text(LEFT, y, row, { size: 8.5, gray: GREY });
    y += 3.8;
  }

  let detailY = billTop;

  pdf.text(RIGHT, detailY, "DETAILS", { size: 7.5, bold: true, gray: GREY, align: "right" });
  detailY += 4.5;

  const details = [
    /* A service business (salon, spa, clinic) has no pickup or delivery to name. */
    ...(isServiceTemplate(tenant.template) ? [] : [["Type", String(invoice.mode || "order").replaceAll("_", " ")]]),
    ...buyerIdentityRows(invoice).map(([label, value]) => [sentence(label), value]),
  ];

  for (const [label, value] of details) {
    const room = 52 - textWidth(`${label}:`, 8.5) - 6;
    const lines = wrapText(String(value), Math.max(room, 20), 8.5, true);

    pdf.text(RIGHT - 52, detailY, `${label}:`, { size: 8.5, gray: GREY });

    for (const row of lines) {
      pdf.text(RIGHT, detailY, row, { size: 8.5, bold: true, align: "right" });
      detailY += 4;
    }
  }

  y = Math.max(y, detailY) + 3;

  /* ---- item table ---- */

  function drawTableHead() {
    pdf.rect(LEFT, y, RIGHT - LEFT, 6.5, { fill: shade, stroke: false });

    const head = (key, label, align = "left") => {
      const [x, w] = cols[key];

      pdf.text(align === "right" ? x + w : x + 1, y + 4.5, label, { size: 8, bold: true, align });
    };

    head("no", "#");
    head("item", "Item");
    if (withTax) head("hsn", "HSN/SAC");
    head("qty", "Qty", "right");
    head("rate", "Rate", "right");
    if (withTax) head("gst", "GST", "right");
    head("amount", "Amount", "right");
    y += 6.5;
  }

  drawTableHead();

  const items = billableItems(invoice.items);
  const taxByLine = items.map((item) => Number(item.gstRate));

  items.forEach((item, index) => {
    const qty = Number(item.qty || 1);
    const unit = Number(item.unitPrice || 0);
    const rows = wrapText(item.name || "", cols.item[1] - 2, 9, true);
    const options = optionText(item) ? wrapText(optionText(item), cols.item[1] - 2, 7.5) : [];
    const height = rows.length * 4 + options.length * 3.3 + 2.4;

    room(height);

    pdf.text(cols.no[0] + 1, y + 4, String(index + 1), { size: 8.5 });

    rows.forEach((row, i) => pdf.text(cols.item[0] + 1, y + 4 + i * 4, row, { size: 9, bold: true }));
    options.forEach((row, i) => pdf.text(cols.item[0] + 1, y + 4 + rows.length * 4 + i * 3.3 - 0.4, row, { size: 7.5, gray: GREY }));

    if (withTax) pdf.text(cols.hsn[0] + 1, y + 4, item.hsnSac || "-", { size: 8.5 });

    pdf.text(cols.qty[0] + cols.qty[1], y + 4, String(qty), { size: 8.5, align: "right" });
    pdf.text(cols.rate[0] + cols.rate[1], y + 4, rupees(unit), { size: 8.5, align: "right" });

    if (withTax) {
      pdf.text(cols.gst[0] + cols.gst[1], y + 4, Number.isFinite(taxByLine[index]) ? `${taxByLine[index]}%` : "-", { size: 8.5, align: "right" });
    }

    pdf.text(cols.amount[0] + cols.amount[1], y + 4, rupees(qty * unit), { size: 8.5, bold: true, align: "right" });

    y += height;
    pdf.line(LEFT, y, RIGHT, y, { gray: 0.82, width: 0.15 });
  });

  y += 5;

  /* ---- totals (right) and rate table (left) ---- */

  const totals = [["Subtotal", rupees(invoice.subtotal)]];

  if (Number(invoice.deliveryFee) > 0) totals.push(["Delivery", rupees(invoice.deliveryFee)]);
  if (Number(invoice.discount) > 0) totals.push(["Discount", `- ${rupees(invoice.discount)}`]);
  if (withTax) gst.rows.forEach(([label, value]) => totals.push([sentence(label), rupees(value)]));
  if (legacyTax) totals.push([`GST (${Number(invoice.taxRate || 0)}%)`, rupees(invoice.taxAmount)]);

  const refund = invoice.docType === "credit_note";

  room(totals.length * 5 + 30);

  const blockTop = y;
  const totalsX = 128;

  for (const [label, value] of totals) {
    pdf.text(totalsX, y + 3.5, label, { size: 9, gray: GREY });
    pdf.text(RIGHT, y + 3.5, value, { size: 9, align: "right" });
    y += 5;
  }

  y += 1;
  pdf.rect(totalsX - 2, y, RIGHT - totalsX + 2, 9, { fill: shade, stroke: true, width: 0.3, gray: ink });
  pdf.text(totalsX, y + 6.2, refund ? "Refund" : "Total", { size: 11, bold: true });
  pdf.text(RIGHT - 1.5, y + 6.2, rupees(invoice.total), { size: 11, bold: true, align: "right" });

  const totalsBottom = y + 9;

  /* Rate-wise table, left of the totals. */
  let tableY = blockTop;

  if (gst.table.length) {
    pdf.text(LEFT, tableY + 3.5, "GST SUMMARY", { size: 7.5, bold: true, gray: GREY });
    tableY += 6;

    const heads = [["HSN/SAC", LEFT, "left"], ["Rate", LEFT + 42, "right"], ["Taxable", LEFT + 70, "right"], ["Tax", LEFT + 96, "right"]];

    heads.forEach(([label, x, align]) => pdf.text(x, tableY + 3, label, { size: 8, bold: true, align }));
    tableY += 5;
    pdf.line(LEFT, tableY - 1, LEFT + 98, tableY - 1, { gray: 0.7, width: 0.15 });

    for (const part of gst.table) {
      pdf.text(LEFT, tableY + 3, String(part.hsnSac), { size: 8.5 });
      pdf.text(LEFT + 42, tableY + 3, `${part.rate}%`, { size: 8.5, align: "right" });
      pdf.text(LEFT + 70, tableY + 3, rupees(part.taxable), { size: 8.5, align: "right" });
      pdf.text(LEFT + 96, tableY + 3, rupees(part.tax), { size: 8.5, align: "right" });
      tableY += 4.6;
    }

    if (gst.included) {
      pdf.text(LEFT, tableY + 3, "GST is included in the item prices above.", { size: 7.5, gray: GREY });
      tableY += 4;
    }
  }

  y = Math.max(totalsBottom, tableY) + 6;

  /* ---- words, payments, notes ---- */

  const words = totalInWords(invoice);

  if (words) {
    room(10);
    for (const row of wrapText(words, RIGHT - LEFT, 9, true)) {
      pdf.text(LEFT, y, row, { size: 9, bold: true });
      y += 4.2;
    }
    y += 2;
  }

  const payments = (Array.isArray(invoice.payments) ? invoice.payments : []).filter((p) => Number(p.amount) > 0);

  if (payments.length) {
    room(9);
    pdf.text(LEFT, y, "Paid by:", { size: 8.5, gray: GREY });
    pdf.text(LEFT + 15, y, payments.map((p) => `${String(p.method || "paid").toUpperCase()} ${rupees(p.amount)}`).join("   "), { size: 8.5 });
    y += 7;
  }

  /* ---- balance due, UPI QR and bank details ---- */

  const pay = invoice.payment || {};
  const dueNow = Number(pay.due) > 0.005 ? Number(pay.due) : 0;
  const bank = seller.bank || {};
  const bankLines = [
    bank.accountName && `Account name: ${bank.accountName}`,
    bank.accountNumber && `Account no: ${bank.accountNumber}`,
    bank.ifsc && `IFSC: ${bank.ifsc}`,
    bank.bankName && `Bank: ${bank.bankName}`,
  ].filter(Boolean);
  const upiLink = seller.showUpiQr && dueNow > 0 && invoice.docType !== "credit_note"
    ? upiPayUri({ upiId: seller.upiId, name: seller.upiName || seller.tradeName || seller.name, amount: dueNow, note: invoice.number })
    : "";
  const qr = upiLink ? qrRows(upiLink) : null;

  if (dueNow > 0 && invoice.status === "issued") {
    room(9);
    pdf.text(LEFT, y, `Balance due: ${rupees(dueNow)}`, { size: 10, bold: true, gray: accent || 0 });

    if (pay.dueDate) {
      const day = new Date(`${pay.dueDate}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

      pdf.text(LEFT + 62, y, `Due by ${day}${pay.overdue ? ` (${pay.daysOverdue} days overdue)` : ""}`, { size: 9, bold: pay.overdue });
    }

    y += 7;
  }

  if (bankLines.length || qr) {
    const blockHeight = Math.max(qr ? 38 : 0, 6 + bankLines.length * 4);

    room(blockHeight + 4);
    if (bankLines.length) pdf.text(LEFT, y, "PAY BY BANK TRANSFER", { size: 7.5, bold: true, gray: GREY });

    bankLines.forEach((line, index) => pdf.text(LEFT, y + 4.8 + index * 4, line, { size: 8.5 }));

    if (qr) {
      pdf.text(RIGHT - 15, y, "SCAN TO PAY", { size: 7.5, bold: true, gray: GREY, align: "center" });
      pdf.qr(RIGHT - 30, y + 2, 30, qr);
      pdf.text(RIGHT - 15, y + 35.5, seller.upiId, { size: 7, gray: GREY, align: "center" });
    }

    y += blockHeight + 4;
  }

  const notes = footerNoteLines(invoice);

  if (notes.length) {
    room(10 + notes.length * 8);
    pdf.text(LEFT, y, "NOTES", { size: 7.5, bold: true, gray: GREY });
    y += 4;

    for (const note of notes) {
      for (const row of wrapText(note, 110, 8.5)) {
        pdf.text(LEFT, y, row, { size: 8.5 });
        y += 3.9;
      }
    }

    y += 2;
  }

  const signatory = signatoryLines(invoice);

  if (signatory.length || images.signature || images.stamp) {
    room(30);
    if (signatory[0]) pdf.text(RIGHT, y, signatory[0], { size: 8.5, align: "right" });

    /* Stamp to the left of the signature, both sitting on the signing line. */
    pdf.image(RIGHT - 82, y + 1.5, 30, 14.5, images.stamp);
    pdf.image(RIGHT - 48, y + 3, 46, 12.5, images.signature);
    pdf.line(RIGHT - 50, y + 16, RIGHT, y + 16, { gray: 0.5, width: 0.2 });
    pdf.text(RIGHT, y + 20, signatory[1] || "Authorised signatory", { size: 8.5, bold: true, align: "right" });
    y += 24;
  }

  /* ---- footer on every page ---- */

  for (let page = 0; page < pdf.pageCount; page += 1) {
    pdf.page = pdf.pages[page];
    pdf.line(LEFT, A4.height - 12, RIGHT, A4.height - 12, { gray: 0.8, width: 0.15 });
    pdf.text(LEFT, A4.height - 8, `This is a computer generated ${title.toLowerCase()}. No signature is required.`, { size: 7.5, gray: GREY });
    pdf.text(RIGHT, A4.height - 8, `Page ${page + 1} of ${pdf.pageCount}`, { size: 7.5, gray: GREY, align: "right" });
  }

  return pdf.toBytes();
}

