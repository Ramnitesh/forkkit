/*
 * Print one invoice the way the business chose (Settings, Tax & invoices, "Default print"):
 *
 *   auto     thermal receipt on a connected printer, else the invoice page's print dialog
 *   thermal  thermal receipt (asks to pair a printer if none is saved), else the page
 *   a4       the A4 PDF, in a new tab
 *   page     the invoice page's print dialog, in a new tab
 *
 * Everything that is not the thermal printer opens in a NEW tab. A browser only
 * lets a click pair a Bluetooth/USB printer and opening a tab uses that click
 * up, so the tab is opened only when the printer is not going to be used.
 * Browser only.
 */
import { loadPrintFormat } from "@/lib/pos/seller-tax";
import { buildReceiptBytes } from "./escpos";
import { hasSavedPrinter, isDirectPrintSupported, printToDevice } from "./printer-transport";

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}` });

/** Whether this click should go to the thermal printer. */
export function usesThermal(format, { pairing = true } = {}) {
  if (format !== "auto" && format !== "thermal") return false;
  if (!isDirectPrintSupported()) return false;

  return format === "thermal" || pairing || hasSavedPrinter();
}

async function fetchInvoice(invoiceId) {
  const res = await fetch(`/api/business/invoices/${encodeURIComponent(invoiceId)}`, { headers: authHeaders() });
  const payload = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(payload.error || "Failed to load invoice");

  return payload;
}

/** Show the A4 PDF in the given tab. */
async function showPdf(invoiceId, tab) {
  const res = await fetch(`/api/business/invoices/${encodeURIComponent(invoiceId)}/pdf`, { headers: authHeaders() });

  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not create the PDF");

  tab.location.href = URL.createObjectURL(await res.blob());
}

/**
 * @param {string} invoiceId
 * @param {object} [options]
 * @param {boolean} [options.pairing] a printer that is not saved yet may be asked for (default true)
 * @param {Window|null} [options.tab] a tab already opened from the click
 * @param {string} [options.format] skip reading the setting
 * @returns {Promise<{ kind: "thermal" | "pdf" | "page", name?: string }>}
 */
export async function printInvoiceInFormat(invoiceId, { pairing = true, tab: given = null, format: forced = null } = {}) {
  const format = forced || (await loadPrintFormat());
  const thermal = usesThermal(format, { pairing });
  const tab = thermal ? given : given || window.open("", "_blank");

  if (!thermal && !tab) throw new Error("Allow pop-ups to open the invoice");

  try {
    if (format === "a4") {
      await showPdf(invoiceId, tab);

      return { kind: "pdf" };
    }

    const payload = await fetchInvoice(invoiceId);

    if (thermal) {
      try {
        const name = await printToDevice(
          buildReceiptBytes(payload, { url: `${window.location.origin}${payload.shareUrl}` }),
        );

        given?.close();

        return { kind: "thermal", name };
      } catch (error) {
        /* No printer, or it was not chosen: carry on to the page. */
        if (error?.code !== "cancel") console.error("Direct print failed:", error);

        const fallback = given || window.open("", "_blank");

        if (!fallback) throw new Error("Allow pop-ups to open the invoice");

        fallback.location.href = `${window.location.origin}${payload.shareUrl}${payload.shareUrl.includes("?") ? "&" : "?"}print=1`;

        return { kind: "page", fellBack: true };
      }
    }

    tab.location.href = `${window.location.origin}${payload.shareUrl}${payload.shareUrl.includes("?") ? "&" : "?"}print=1`;

    return { kind: "page" };
  } catch (error) {
    tab?.close();
    throw error;
  }
}
