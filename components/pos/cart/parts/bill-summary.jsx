"use client";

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
  billing,
  onBillingChange,
  invoiced,
  controlsDisabled,
  collectedAmount,
  alreadyPaid,
  isTopUp,
}) {
  /* GST and discounts are worked out when the bill is collected; a bill already paid shows them. */
  const showGst = alreadyPaid && !isTopUp;
  const shownTotal = showGst
    ? pricing.total
    : Number(pricing.subtotal || 0) + Number(pricing.deliveryFee || 0);

  return (
    <div className="max-h-[56vh] overflow-y-auto overscroll-contain bg-muted/60 px-3 pb-1 pt-1 sm:max-h-none sm:overflow-visible sm:pb-1.5 sm:pt-1.5">
      {pricing.deliveryFee > 0 && (
        <div className="flex items-center justify-between text-[10px] leading-none sm:text-[11px]">
          <span className="text-muted-foreground">Delivery</span>
          <span className="font-semibold text-foreground">{inr(pricing.deliveryFee)}</span>
        </div>
      )}

      {showGst && (
        <div className="flex items-center justify-between gap-2 text-[10px] leading-none sm:text-[11px]">
          <span className="inline-flex items-center gap-1">
            <span className="text-muted-foreground">GST</span>
            <GstDetail pricing={pricing} />
          </span>
          <span className="font-semibold tabular-nums text-foreground">{inr(pricing.taxAmount)}</span>
        </div>
      )}

      <BillAs
        billing={billing}
        onChange={onBillingChange}
        disabled={controlsDisabled || invoiced}
      />

      <div className="mt-0.5 flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1">
        <div className="flex min-w-0 items-center gap-2.5 text-[9px]">
          <span className="shrink-0 font-bold uppercase tracking-wide text-muted-foreground">
            {showGst ? "Total" : "Subtotal"}
          </span>

          {Number(collectedAmount || 0) > 0 && (
            <span className="shrink-0 text-success">
              Paid <span className="font-bold">{inr(collectedAmount)}</span>
            </span>
          )}

          {!alreadyPaid || isTopUp ? (
            <span className="shrink-0 text-muted-foreground">GST and discounts at payment</span>
          ) : null}
        </div>

        <span className="shrink-0 text-sm font-bold leading-5 tracking-tight text-foreground">
          {inr(shownTotal)}
        </span>
      </div>
    </div>
  );
}
