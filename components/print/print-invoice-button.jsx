"use client";

import { useState } from "react";
import { Printer, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { printInvoiceInFormat } from "@/lib/printing/print-invoice";

/* Prints the way the business chose in Settings (thermal, A4 PDF or the print page); errors show as a toast. */
export async function printInvoice(invoiceId) {
  try {
    const result = await printInvoiceInFormat(invoiceId);

    if (result.kind === "thermal") toast.success(`Printed on ${result.name}`);
    else if (result.fellBack) toast.info("Couldn't reach the printer - opened the print page instead");
  } catch (error) {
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
