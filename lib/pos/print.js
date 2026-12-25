import {
  buildCashDrawerKickBytes,
  buildKotBytes,
  buildOrderBillBytes,
  buildReceiptBytes,
  getDeliveryAddress,
  scheduleHasTime,
} from "@/lib/printing/escpos";
import { getOrderBill } from "../payments/order-bill.js";
import { getOrderPaymentState } from "../payments/order-payment-state.js";
import { billableItems } from "../orders/order-items.js";
import { draftBillTitle, sellerIdentityLines } from "../printing/invoice-gst-layout.js";
import { loadSellerTax } from "./seller-tax.js";
import { isServiceTemplate } from "../catalog/product-types.js";
import { formatOrderItemOptions } from "@/lib/catalog/product-options";
import {
  hasSavedPrinter,
  isDirectPrintSupported,
  printToDevice,
} from "@/lib/printing/printer-transport";

const inr = (value) => `Rs. ${Number(value || 0).toLocaleString("en-IN")}`;

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/* Variant/add-on/message detail on the printed bill. */
const itemOptionText = (item) =>
  formatOrderItemOptions(item, { includePrices: true }).join(" · ");

function printHtml(html) {
  if (typeof document === "undefined") return;

  const frame = document.createElement("iframe");
  let printed = false;

  const run = () => {
    if (printed) return;
    printed = true;

    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } finally {
      window.setTimeout(() => frame.remove(), 1500);
    }
  };

  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.onload = run;
  frame.srcdoc = html;

  document.body.appendChild(frame);

  window.setTimeout(run, 800);
}

function formatTime(value) {
  try {
    return new Date(value || Date.now()).toLocaleString("en-IN", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return new Date().toLocaleString("en-IN");
  }
}

/* Format scheduled date and time. */
const formatScheduledDateTime = (order) => {
  const scheduledDate =
    order.scheduledDate ||
    order.deliveryDate ||
    order.bookingDate ||
    order.scheduledAt ||
    order.deliveryScheduledAt;

  /*
   * Nothing writes the dedicated *Time fields - the register and the cart
   * both store one `scheduledAt` instant - so the clock time is read back
   * from that value below whenever these stay empty.
   */
  let scheduledTime =
    order.scheduledTime || order.deliveryTime || order.bookingTime || "";

  if (!scheduledDate && !scheduledTime) return "";

  let date = "";

  if (scheduledDate) {
    const raw = String(scheduledDate);
    const d = new Date(raw);

    if (Number.isNaN(d.getTime())) {
      date = raw;
    } else {
      const today = new Date();

      const sameDay =
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate();

      date = sameDay
        ? "Today"
        : d.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          });

      if (!scheduledTime && scheduleHasTime(raw)) {
        scheduledTime = d.toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
        });
      }
    }
  }

  return [date, scheduledTime].filter(Boolean).join(" · ");
};

/* Delivery address. */
function getSpecialInstructions(order) {
  return (
    order.specialInstructions ||
    order.specialInstruction ||
    order.customerInstructions ||
    order.notes ||
    ""
  );
}

/* Generate a short Order ID from the first six characters. */
function getOrderId(order) {
  return (
    String(order.id || "")
      .slice(0, 6)
      .toUpperCase() || "-"
  );
}

/* Normalize payment status. */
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

function ticketHtml({ order, tenant, bill = false, slip = false }) {
  const showBill = bill || slip;

  const deliveryMode = String(order.mode || "").toLowerCase() === "delivery";

  const deliveryAddress = deliveryMode ? getDeliveryAddress(order) : "";

  const scheduledDateTime = formatScheduledDateTime(order);

  const specialInstructions = getSpecialInstructions(order);

  const customerPhone = order.customer?.phone || order.phone || "";

  const paymentStatus = getPaymentStatus(order);

  const items = (order.items || [])
    .map(
      (item) => `
        <div class="item">
          <div class="row">
            <span>${escapeHtml(item.name)}</span>
            <span>
              ${
                showBill
                  ? inr(Number(item.unitPrice || 0) * Number(item.qty || 1))
                  : ""
              }
            </span>
          </div>

          ${
            itemOptionText(item)
              ? `<div class="muted">${escapeHtml(itemOptionText(item))}</div>`
              : ""
          }

          ${
            item.notes
              ? `<div class="muted">Note: ${escapeHtml(item.notes)}</div>`
              : ""
          }

          <div class="muted">
            ${Number(item.qty || 1)} x ${showBill ? inr(item.unitPrice) : ""}
          </div>
        </div>`,
    )
    .join("");

  return `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />

      <title>
        ${slip ? "Payment Slip" : bill ? "Bill" : "KOT"}
        ${escapeHtml(getOrderId(order))}
      </title>

      <style>
        @page {
          size: 80mm auto;
          margin: 4mm;
        }

        * {
          box-sizing: border-box;
        }

        body {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 11px;
          color: #111;
        }

        h1 {
          font-size: 16px;
          margin: 0 0 2px;
          text-align: center;
        }

        h2 {
          font-size: 12px;
          margin: 6px 0 4px;
          text-align: center;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .token {
          font-size: 28px;
          font-weight: 800;
          text-align: center;
          margin: 6px 0;
          letter-spacing: 2px;
        }

        .center {
          text-align: center;
        }

        .muted {
          color: #555;
        }

        .row {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          align-items: flex-start;
        }

        .sep {
          border-top: 1px dashed #777;
          margin: 6px 0;
        }

        .item {
          margin: 5px 0;
        }

        .total {
          font-size: 18px;
          font-weight: 800;
        }

        .bold {
          font-weight: 700;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 10px;
        }

        th, td {
          padding: 3px 0;
          vertical-align: top;
        }

        th {
          text-align: left;
          border-bottom: 1px dashed #777;
        }

        .right {
          text-align: right;
        }

        .center-cell {
          text-align: center;
        }

        .delivery-info,
        .instructions {
          margin: 7px 0;
          padding: 6px;
          border: 1px dashed #777;
          overflow-wrap: anywhere;
          line-height: 1.5;
        }

        .delivery-info .bold,
        .instructions .bold {
          margin-bottom: 3px;
        }
      </style>
    </head>

    <body>
      <h1>${escapeHtml(tenant?.name || "Order")}</h1>

      ${
        tenant?.address
          ? `<div class="center muted">${escapeHtml(tenant.address)}</div>`
          : ""
      }

      ${
        tenant?.phone
          ? `<div class="center muted">Ph: ${escapeHtml(tenant.phone)}</div>`
          : ""
      }

      ${
        bill && !slip
          ? sellerIdentityLines({ seller: tenant?.seller })
              .map((line) => `<div class="center muted">${escapeHtml(line)}</div>`)
              .join("")
          : ""
      }

      <h2>
        ${
          slip
            ? "PAYMENT RECEIPT - PARCEL COPY"
            : bill
              ? draftBillTitle(order).toUpperCase()
              : "KITCHEN ORDER TICKET"
        }
      </h2>

      ${!bill || slip ? `<div class="token">${escapeHtml(order.token || "-")}</div>` : ""}

      <div class="row">
        <span class="muted">Order ID</span>
        <span class="bold">${escapeHtml(getOrderId(order))}</span>
      </div>

      <div class="row">
        <span class="muted">Date & Time</span>
        <span>${escapeHtml(formatTime(order.createdAt))}</span>
      </div>

      ${
        isServiceTemplate(tenant?.template)
          ? ""
          : `<div class="row">
        <span class="muted">Mode</span>
        <span class="bold">${escapeHtml(String(order.mode || "pickup").toUpperCase())}</span>
      </div>`
      }

      ${
        order.customer?.name
          ? `<div class="row">
               <span class="muted">Customer</span>
               <span>${escapeHtml(order.customer.name)}</span>
             </div>`
          : ""
      }

      ${
        customerPhone
          ? `<div class="row">
               <span class="muted">Phone</span>
               <span>${escapeHtml(customerPhone)}</span>
             </div>`
          : ""
      }

      ${
        deliveryAddress
          ? `<div class="delivery-info">
               <div class="bold">DELIVERY ADDRESS</div>
               <div>${escapeHtml(deliveryAddress)}</div>
             </div>`
          : ""
      }

      ${
        scheduledDateTime
          ? `<div class="row">
               <span class="muted">Scheduled For</span>
               <span class="bold">${escapeHtml(scheduledDateTime)}</span>
             </div>`
          : ""
      }

      ${
        bill && !slip && order.buyerGstin
          ? `<div class="row">
               <span class="muted">Buyer GSTIN</span>
               <span>${escapeHtml(order.buyerGstin)}</span>
             </div>`
          : ""
      }

      ${
        bill && !slip && order.invoiceNumber
          ? `<div class="row">
               <span class="muted">Invoice No</span>
               <span>${escapeHtml(order.invoiceNumber)}</span>
             </div>`
          : ""
      }

      <div class="sep"></div>

      ${
        showBill
          ? `<table>
               <thead>
                 <tr>
                   <th>Item</th>
                   <th class="center-cell">Qty</th>
                   <th class="right">Rate</th>
                   <th class="right">Amt</th>
                 </tr>
               </thead>

               <tbody>
                 ${billableItems(order.items)
                   .map(
                     (item) => `
                       <tr>
                         <td>
                           ${escapeHtml(item.name)}
                           ${
                             itemOptionText(item)
                               ? `<br/><span class="muted">${escapeHtml(itemOptionText(item))}</span>`
                               : ""
                           }
                           ${
                             item.notes
                               ? `<br/><span class="muted">Note: ${escapeHtml(item.notes)}</span>`
                               : ""
                           }
                         </td>

                         <td class="center-cell">${Number(item.qty || 1)}</td>

                         <td class="right">${inr(item.unitPrice)}</td>

                         <td class="right bold">
                           ${inr(Number(item.unitPrice || 0) * Number(item.qty || 1))}
                         </td>
                       </tr>`,
                   )
                   .join("")}
               </tbody>
             </table>`
          : items || "<div class='muted'>No items</div>"
      }

      ${
        showBill
          ? `<div class="sep"></div>

             <div class="row">
               <span>Items / Qty</span>
               <span>
                 ${billableItems(order.items).length} /
                 ${billableItems(order.items).reduce((s, i) => s + Number(i.qty || 1), 0)}
               </span>
             </div>

             <div class="row">
               <span>Subtotal</span>
               <span>${inr(order.subtotal)}</span>
             </div>

             ${
               Number(order.deliveryFee || 0) > 0
                 ? `<div class="row">
                      <span>Delivery</span>
                      <span>${inr(order.deliveryFee)}</span>
                    </div>`
                 : ""
             }

             ${
               Number(order.membershipDiscount || 0) > 0
                 ? `<div class="row">
                      <span>Membership Discount</span>
                      <span>-${inr(order.membershipDiscount)}</span>
                    </div>`
                 : ""
             }

             ${
               Number(order.manualDiscount || 0) > 0
                 ? `<div class="row">
                      <span>Manual Discount</span>
                      <span>-${inr(order.manualDiscount)}</span>
                    </div>`
                 : ""
             }

             ${
               Number(order.discount || 0) > 0 &&
               !Number(order.pointsRedeemed || 0) &&
               Number(order.membershipDiscount || 0) === 0 &&
               Number(order.manualDiscount || 0) === 0
                 ? `<div class="row">
                      <span>Discount</span>
                      <span>-${inr(order.discount)}</span>
                    </div>`
                 : ""
             }

             ${
               Number(order.taxAmount || 0) > 0
                 ? `<div class="row">
                      <span>GST (${Number(order.taxRate || 0)}%)</span>
                      <span>${inr(order.taxAmount)}</span>
                    </div>`
                 : ""
             }

             <div class="sep"></div>

             <div class="row total">
               <span>TOTAL</span>
               <span>${inr(order.total)}</span>
             </div>

             ${getOrderBill(order)
               .payments.filter((line) => !line.key.startsWith("paid"))
               .map(
                 (line) => `<div class="row">
                      <span>${escapeHtml(line.label)}</span>
                      <span>${inr(line.amount)}</span>
                    </div>`,
               )
               .join("")}

             ${
               Array.isArray(order.payments) && order.payments.length
                 ? order.payments
                     .map(
                       (p) => `
                         <div class="row">
                           <span>${escapeHtml(p.method === "outstanding" ? "ON ACCOUNT" : String(p.method || "PAYMENT").toUpperCase())}</span>
                           <span>
                             ${inr(p.amount)}
                             ${
                               p.tendered
                                 ? ` (Tender: ${inr(p.tendered)} / Change: ${inr(p.change || 0)})`
                                 : ""
                             }
                           </span>
                         </div>
                       `,
                     )
                     .join("")
                 : ""
             }

             ${
               order.paymentType &&
               !(Array.isArray(order.payments) && order.payments.length)
                 ? `<div class="row">
                      <span>Paid By</span>
                      <span>${escapeHtml(String(order.paymentType).toUpperCase())}</span>
                    </div>`
                 : ""
             }

             ${
               order.paymentSource
                 ? `<div class="row">
                      <span>Payment Source</span>
                      <span>${escapeHtml(String(order.paymentSource).toUpperCase())}</span>
                    </div>`
                 : ""
             }

             ${
               paymentStatus
                 ? `<div class="row">
                      <span>Payment Status</span>
                      <span class="bold">${escapeHtml(paymentStatus)}</span>
                    </div>`
                 : ""
             }`
          : ""
      }

      ${
        specialInstructions
          ? `<div class="sep"></div>
             <div class="instructions">
               <div class="bold">SPECIAL INSTRUCTIONS</div>
               <div>${escapeHtml(specialInstructions)}</div>
             </div>`
          : ""
      }

      <div class="sep"></div> 

      <div class="center muted">
        Printed: ${escapeHtml(formatTime(new Date()))}
      </div>

      <div class="center muted">
        ${slip ? "Payment received - keep with parcel" : "Thank you for choosing us!"}
      </div>
    </body>
  </html>`;
}

async function printTicket({ order, tenant: baseTenant, bill = false, slip = false }) {
  const showBill = bill || slip;
  const seller = bill ? await loadSellerTax() : null;
  const tenant = seller ? { ...baseTenant, seller } : baseTenant;

  if (isDirectPrintSupported()) {
    try {
      const name = await printToDevice(
        showBill
          ? buildOrderBillBytes({ order, tenant })
          : buildKotBytes({ order, tenant }),
      );

      return { direct: true, name };
    } catch {
      // Fall back to browser printing if direct printing fails.
    }
  }

  printHtml(ticketHtml({ order, tenant, bill, slip }));

  return { direct: false };
}

export function printKitchenTicket(order, tenant) {
  return printTicket({ order, tenant, bill: false });
}

export function printOrderBill(order, tenant) {
  return printTicket({ order, tenant, bill: true });
}

/* Payment-only soft copy for parcel/pickup; never a GST invoice. */
export function printPaymentSlip(order, tenant) {
  return printTicket({ order, tenant, bill: true, slip: true });
}

export async function printInvoiceById(invoiceId, { printWindow: given = null } = {}) {
  const direct = isDirectPrintSupported() && hasSavedPrinter();
  const printWindow = direct ? null : given || window.open("", "_blank");

  if (!direct && !printWindow) {
    throw new Error("Allow pop-ups to print the invoice");
  }

  const token = localStorage.getItem("indocia-token");
  let res;

  try {
    res = await fetch(`/api/business/invoices/${invoiceId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    printWindow?.close();
    throw error;
  }

  const payload = await res.json();

  if (!res.ok) {
    printWindow?.close();
    throw new Error(payload.error || "Failed to load invoice");
  }

  if (direct) {
    const name = await printToDevice(
      buildReceiptBytes(payload, {
        url: `${window.location.origin}${payload.shareUrl}`,
      }),
    );

    return { direct: true, name, payload };
  }

  printWindow.location.href = `${window.location.origin}${payload.shareUrl}${payload.shareUrl.includes("?") ? "&" : "?"}print=1`;

  return { direct: false, payload };
}

export async function kickCashDrawer() {
  if (!isDirectPrintSupported() || !hasSavedPrinter()) return false;

  await printToDevice(buildCashDrawerKickBytes());

  return true;
}
