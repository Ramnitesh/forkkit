"use client";

import { useState } from "react";
import { Printer, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { buildReceiptBytes } from "@/lib/printing/escpos";
import {
  isDirectPrintSupported,
  printToDevice,
} from "@/lib/printing/printer-transport";

/* Open the invoice with the print dialog in a new tab; the same tab if the browser blocks the pop-up. */
function openPrintView(tab, href) {
  const target = tab || window.open(href, "_blank");

  if (target && tab) tab.location.href = href;
  else if (!target) window.location.assign(href);
}

/*
 * Prints straight away, or opens the invoice in a NEW tab with the print dialog.
 *
 * A browser only lets a click pair a Bluetooth/USB printer, and opening a tab
 * uses that click up. So where direct printing exists, the printer is tried
 * first and the tab opens only if it fails; elsewhere the tab is opened first,
 * from the click, so pop-up blockers allow it. Errors are shown as a toast.
 */
export async function printInvoice(invoiceId) {
  const direct = isDirectPrintSupported();
  const tab = direct ? null : window.open("", "_blank");

  if (!direct && !tab) {
    toast.error("Allow pop-ups to open the invoice");
    return;
  }

  try {
    const token = localStorage.getItem("indocia-token");
    const res = await fetch(`/api/business/invoices/${invoiceId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await res.json();

    if (!res.ok) throw new Error(payload.error || "Failed to load invoice");

    if (direct) {
      try {
        const bytes = buildReceiptBytes(payload, {
          url: `${window.location.origin}${payload.shareUrl}`,
        });
        const deviceName = await printToDevice(bytes);

        toast.success(`Printed on ${deviceName}`);
        return;
      } catch (error) {
        console.error("Direct print failed:", error);

        toast.info(
          error?.code === "cancel"
            ? "Printer not selected - opening print dialog instead"
            : "Couldn't reach the printer - opening print dialog instead",
        );
      }
    }

    openPrintView(
      tab,
      `${window.location.origin}${payload.shareUrl}${payload.shareUrl.includes("?") ? "&" : "?"}print=1`,
    );
  } catch (error) {
    tab?.close();
    toast.error(error.message);
  }
}

/**
 * Print an invoice straight from the dashboard.
 *
 * Direct path: pairs over Web Bluetooth/USB (once) and pushes raw
 * ESC/POS bytes to the thermal printer. Fallback: opens the shareable
 * invoice view with ?print=1, which triggers the browser print dialog.
 */
export default function PrintInvoiceButton({
  invoiceId,
  size = "sm",
  variant = "outline",
  className = "",
}) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    await printInvoice(invoiceId);
    setBusy(false);
  };

  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      disabled={busy}
      onClick={run}
      aria-label="Print invoice"
    >
      {busy ? (
        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
      ) : (
        <Printer className="mr-1 h-3.5 w-3.5" />
      )}
      Print
    </Button>
  );
}
