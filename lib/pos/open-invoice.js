import { printInvoiceInFormat, usesThermal } from "@/lib/printing/print-invoice";
import { orderBalanceDue } from "@/lib/payments/order-payments";
import { printPaymentSlip } from "./print";
import { loadPrintFormat } from "./seller-tax";

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}` });

/**
 * The invoice of an order: the one it already has, else (for a completed
 * order) one made on the spot, else null. Also returns the order's status.
 */
async function findInvoice(orderId) {
  const res = await fetch(`/api/business/orders/${encodeURIComponent(orderId)}`, { headers: authHeaders() });

  if (!res.ok) throw new Error("Could not load this order");

  const data = await res.json().catch(() => ({}));
  const order = data.order || {};
  const invoiceId = order.invoiceId || data.invoiceId || data.invoice?.id || null;

  if (invoiceId) return { invoiceId, order };

  if (String(order.status || "").toLowerCase() !== "completed") return { invoiceId: null, order };

  const made = await fetch(`/api/business/orders/${encodeURIComponent(orderId)}/invoice`, {
    method: "POST",
    headers: authHeaders(),
  });
  const created = made.ok ? await made.json().catch(() => ({})) : {};

  return { invoiceId: created.invoice?.id || null, order };
}

/**
 * The one behaviour behind every "Invoice" / "View invoice" button in the register.
 * It prints the way the business chose (Settings, Tax & invoices, "Default print"):
 * thermal receipt, A4 PDF or the invoice page, each in a new tab where a tab is
 * used. "Automatic" means a saved thermal printer gets the receipt directly and
 * anything else opens the invoice page. The register never asks to pair a new
 * printer here.
 * An order that has no invoice yet (paid, but still waiting to be completed, as
 * when the owner keeps payment and delivery separate) gets its payment slip, so
 * the button never dead-ends. An unpaid bill says what to do instead.
 *
 * Call it straight from the click: the browser window is opened before any
 * waiting so pop-up blockers allow it.
 *
 * Returns { kind: "invoice" | "slip", direct }.
 */
export async function openInvoiceForOrder({ orderId, invoiceId = null, order = null, tenant = null }) {
  const format = await loadPrintFormat();
  const direct = usesThermal(format, { pairing: false });
  const printWindow = direct ? null : window.open("", "_blank");

  if (!direct && !printWindow) throw new Error("Allow pop-ups to open the invoice");

  try {
    let id = invoiceId;
    let record = order;

    if (!id && orderId) {
      const found = await findInvoice(orderId);

      id = found.invoiceId;
      record = { ...(order || {}), ...found.order };
    }

    if (id) {
      const result = await printInvoiceInFormat(id, { pairing: false, tab: printWindow, format });

      return { kind: "invoice", direct: result.kind === "thermal" };
    }

    if (!record || orderBalanceDue(record) > 0.01) {
      throw new Error("Collect the payment to generate the invoice");
    }

    printWindow?.close();

    const slip = await printPaymentSlip(record, tenant);

    return { kind: "slip", direct: Boolean(slip?.direct) };
  } catch (error) {
    printWindow?.close();
    throw error;
  }
}

export const SLIP_INSTEAD_MESSAGE = "Invoice is issued when the order is completed. Printed the payment slip for now.";
