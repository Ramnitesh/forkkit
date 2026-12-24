"use client";

import { ChevronDown } from "lucide-react";
import { inr } from "@/components/pos/shared/pos-utils";
import BillAs from "./bill-as";

/* Which GST rate(s) the figure is made of, and any tax already inside the prices. */
function GstDetail({ pricing }) {
  const rates = pricing.gstRates || [];
  const included = Number(pricing.gstIncluded || 0);

  if (!rates.length && !included) return null;

  const detail = rates.length === 1 ? `@ ${rates[0].rate}%` : rates.map((entry) => `${entry.rate}% ${inr(entry.tax)}`).join(" · ");

  return (
    <span className="text-[9px] font-semibold text-muted-foreground">
      {detail}
      {included > 0 ? `${detail ? " · " : ""}${inr(included)} incl. in prices` : ""}
    </span>
  );
}

/* Subtotal, GST and total. Discounts are applied in the collect-payment screen. */
export default function BillSummary({
  pricing,
  taxRate,
  onTaxRateChange,
  billing,
  onBillingChange,
  invoiced,
  controlsDisabled,
  collectedAmount,
  alreadyPaid,
  isTopUp,
  topUpDue,
}) {
  return (
    <div className="max-h-[56vh] overflow-y-auto overscroll-contain bg-muted/60 px-3 pb-1 pt-1 sm:max-h-none sm:overflow-visible sm:pb-1.5 sm:pt-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] leading-none sm:text-[11px]">
        <span className="inline-flex items-center gap-1">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="font-semibold text-foreground">
            {inr(pricing.subtotal)}
          </span>
        </span>

        {pricing.deliveryFee > 0 && (
          <span className="inline-flex items-center gap-1">
            <span className="text-muted-foreground">Delivery</span>
            <span className="font-semibold text-foreground">
              {inr(pricing.deliveryFee)}
            </span>
          </span>
        )}

        <span className="inline-flex items-center gap-1">
          <span className="text-muted-foreground">GST</span>
          <span className="font-medium text-muted-foreground">
            {inr(pricing.taxAmount)}
          </span>
          {pricing.gstApplied ? (
            <GstDetail pricing={pricing} />
          ) : (
          <span className="relative inline-flex h-4 items-center">
            <select
              value={taxRate}
              disabled={controlsDisabled}
              onChange={(event) =>
                onTaxRateChange(Number(event.target.value))
              }
              className="h-5 min-h-0 appearance-none rounded border border-border bg-card pl-1 pr-3 text-[9px] font-semibold leading-none text-muted-foreground outline-none focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="GST rate"
            >
              {[0, 5, 12, 18, 28].map((rate) => (
                <option key={rate} value={rate}>
                  {rate}%
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 text-muted-foreground/60" />
          </span>
          )}
        </span>
      </div>

      <BillAs
        billing={billing}
        onChange={onBillingChange}
        disabled={controlsDisabled || invoiced}
      />

      <div className="mt-0.5 flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1">
        <div className="flex min-w-0 items-center gap-2.5 text-[9px]">
          <span className="shrink-0 font-bold uppercase tracking-wide text-muted-foreground">
            Total
          </span>

          {Number(collectedAmount || 0) > 0 && (
            <span className="shrink-0 text-success">
              Paid{" "}
              <span className="font-bold">{inr(collectedAmount)}</span>
            </span>
          )}

          <span className="shrink-0 text-primary">
            New payment{" "}
            <span className="font-bold">
              {inr(
                isTopUp ? topUpDue : alreadyPaid ? 0 : Math.max(0, pricing.total - (pricing.pointsValue || 0)),
              )}
            </span>
          </span>
        </div>

        <span className="shrink-0 text-sm font-bold leading-5 tracking-tight text-foreground">
          {inr(pricing.total)}
        </span>
      </div>
    </div>
  );
}
