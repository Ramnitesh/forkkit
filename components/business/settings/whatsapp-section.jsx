"use client";

import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_ENQUIRY_WHATSAPP_MESSAGE,
  formatEnquiryWhatsAppMessage,
} from "@/lib/messaging/whatsapp-settings";
import { Button } from "@/components/ui/button";

export function WhatsappSection({ whatsappSettings, isBusy, setEnquirySettings, t, setAfterOrderSettings }) {
  return (
    <section className="mt-6">
      <h3 className="text-sm font-semibold">WhatsApp</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Keep customers connected without extra steps.
      </p>

      <div className="mt-3 space-y-3">
        <Card className="p-3.5 shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label className="text-sm font-semibold">
                Enquiry on WhatsApp
              </Label>

              <p className="mt-1 text-xs text-muted-foreground">
                Let customers enquire about their cart without placing
                an order.
              </p>
            </div>

            <Switch
              checked={whatsappSettings.enquiry.enabled}
              disabled={isBusy}
              onCheckedChange={(value) =>
                setEnquirySettings({ enabled: value })
              }
            />
          </div>

          {whatsappSettings.enquiry.enabled && (
            <div className="mt-3 border-t pt-3">
              <Label className="text-xs">Enquiry message</Label>

              <p className="mt-1 text-[11px] text-muted-foreground">
                Prefilled when the customer taps Enquiry. Placeholders:{" "}
                {"{storeName}"}, {"{items}"}, {"{total}"}, {"{name}"},{" "}
                {"{phone}"}, {"{notes}"}, {"{mode}"}.
              </p>

              <textarea
                className="mt-2 min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                maxLength={2000}
                disabled={isBusy}
                value={whatsappSettings.enquiry.message}
                onChange={(e) =>
                  setEnquirySettings({ message: e.target.value })
                }
                placeholder={DEFAULT_ENQUIRY_WHATSAPP_MESSAGE}
              />

              <div className="mt-2 flex items-start justify-between gap-2">
                <p className="min-w-0 break-words text-[11px] text-muted-foreground">
                  Preview:{" "}
                  {formatEnquiryWhatsAppMessage(
                    whatsappSettings.enquiry.message,
                    {
                      storeName: t?.name || "Your store",
                      items: "2 × Samosa\n1 × Masala Dosa",
                      total: "₹180",
                      name: "Customer",
                      phone: "+919876543210",
                      notes: "Less spice please",
                      mode: "Pickup",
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
                    setEnquirySettings({
                      message: DEFAULT_ENQUIRY_WHATSAPP_MESSAGE,
                    })
                  }
                >
                  Reset
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="p-3.5 shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label className="text-sm font-semibold">
                Open WhatsApp after ordering
              </Label>

              <p className="mt-1 text-xs text-muted-foreground">
                Open WhatsApp with order details after checkout.
              </p>
            </div>

            <Switch
              checked={whatsappSettings.afterOrder.redirectToWhatsApp}
              disabled={isBusy}
              onCheckedChange={(value) =>
                setAfterOrderSettings({ redirectToWhatsApp: value })
              }
            />
          </div>
        </Card>
      </div>
    </section>
  );
}
