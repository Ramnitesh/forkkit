"use client";

import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

export function CheckoutBehaviour({
  paymentSettings,
  isBusy,
  upiReadyForPayment,
  setOnline,
  paymentsAdvancedOpen,
  setPaymentsAdvancedOpen,
  statusOnPayment,
  savePosSettings,
  paymentStatusOptions,
}) {
  return (
    <section>
      <h3 className="text-sm font-semibold">After the order is placed</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Payment at checkout and the status a paid order gets.
      </p>

      {!paymentSettings.upi.enabled && !paymentSettings.online.connected && (
        <p className="mt-3 rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">
          To collect payment at checkout, first turn on UPI payments under
          Payments.
        </p>
      )}

      {(paymentSettings.upi.enabled || paymentSettings.online.connected) && (
        <Card className="mt-3 p-3.5 shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label className="text-sm font-semibold">
                Collect payment at checkout
              </Label>

              <p className="mt-1 text-xs text-muted-foreground">
                Open payment options immediately after an order is
                placed. {paymentSettings.online.connected
                  ? "Customers pay online and the money goes to your Cashfree account."
                  : "Customers pay directly to your UPI ID."}
              </p>
            </div>

            <Switch
              checked={paymentSettings.online.enabled}
              disabled={
                isBusy ||
                (!upiReadyForPayment && !paymentSettings.online.connected)
              }
              onCheckedChange={(value) => setOnline({ enabled: value })}
            />
          </div>

          {!upiReadyForPayment && !paymentSettings.online.connected && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Add a valid UPI ID to enable this.
            </p>
          )}
        </Card>
      )}

      <Card className="mt-3 p-3.5 shadow-none">
        <button
          type="button"
          aria-expanded={paymentsAdvancedOpen}
          className="flex w-full items-center justify-between gap-2 text-left"
          onClick={() => setPaymentsAdvancedOpen((open) => !open)}
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold">
              Advanced settings
            </span>

            <span className="mt-0.5 block text-xs text-muted-foreground">
              Applies to storefront checkout and POS payments
            </span>
          </span>

          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
              paymentsAdvancedOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {paymentsAdvancedOpen && (
          <div className="mt-3 border-t pt-3">
            <Label className="text-xs">
              Order status after payment
            </Label>

            <Select
              value={statusOnPayment}
              disabled={isBusy}
              onValueChange={(value) =>
                savePosSettings({ statusOnPayment: value })
              }
            >
              <SelectTrigger className="mt-1.5 h-9">
                <SelectValue placeholder="Choose status" />
              </SelectTrigger>

              <SelectContent>
                {paymentStatusOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Used by storefront checkout and POS for all order types.
            </p>
          </div>
        )}
      </Card>
    </section>
  );
}
