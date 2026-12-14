"use client";

import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  formatInvoiceWhatsAppMessage,
} from "@/lib/payments/payment-settings";
import { Button } from "@/components/ui/button";

export function InvoiceMessage({
  invoiceMessageOpen,
  setInvoiceMessageOpen,
  isBusy,
  paymentSettings,
  setInvoiceMessage,
}) {
  return (
    <section className="mt-6">
      <Card className="p-3.5 shadow-none">
        <button
          type="button"
          aria-expanded={invoiceMessageOpen}
          className="flex w-full items-center justify-between gap-2 text-left"
          onClick={() => setInvoiceMessageOpen((open) => !open)}
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold">
              Invoice WhatsApp message
            </span>

            <span className="mt-0.5 block text-xs text-muted-foreground">
              Used by POS “Send Invoice”.
            </span>
          </span>

          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
              invoiceMessageOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {invoiceMessageOpen && (
          <div className="mt-3 border-t pt-3">
            <Label className="text-xs">Message</Label>

            <p className="mt-1 text-[11px] text-muted-foreground">
              Placeholders: {"{customerName}"}, {"{invoiceNumber}"},{" "}
              {"{total}"}, {"{invoiceLink}"}.
            </p>

            <textarea
              className="mt-2 min-h-[110px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              maxLength={2000}
              disabled={isBusy}
              value={paymentSettings.invoiceMessage}
              onChange={(e) => setInvoiceMessage(e.target.value)}
              placeholder={DEFAULT_INVOICE_WHATSAPP_MESSAGE}
            />

            <div className="mt-2 flex items-start justify-between gap-2">
              <p className="min-w-0 break-words text-[11px] text-muted-foreground">
                Preview:{" "}
                {formatInvoiceWhatsAppMessage(
                  paymentSettings.invoiceMessage,
                  {
                    customerName: "Customer",
                    invoiceNumber: "INV-001",
                    total: "₹0",
                    invoiceLink: "https://example.com/invoice",
                  },
                )}
              </p>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={isBusy}
                onClick={() =>
                  setInvoiceMessage(DEFAULT_INVOICE_WHATSAPP_MESSAGE)
                }
              >
                Reset
              </Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
