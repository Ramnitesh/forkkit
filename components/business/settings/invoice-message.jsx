"use client";

import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  formatInvoiceWhatsAppMessage,
} from "@/lib/payments/payment-settings";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function InvoiceMessage({
  isBusy,
  paymentSettings,
  setInvoiceMessage,
}) {
  return (
    <section>
      <Card className="p-3.5 shadow-none">
        <h3 className="text-sm font-semibold">Invoice WhatsApp message</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Used by POS “Send Invoice”.
        </p>

          <div className="mt-3 border-t pt-3">
            <Label className="text-xs">Message</Label>

            <p className="mt-1 text-[11px] text-muted-foreground">
              Placeholders: {"{customerName}"}, {"{invoiceNumber}"},{" "}
              {"{total}"}, {"{invoiceLink}"}.
            </p>

            <Textarea
              className="mt-2 min-h-[110px]"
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
      </Card>
    </section>
  );
}
