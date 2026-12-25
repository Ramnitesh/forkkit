"use client";

/*
 * The collect-payment amounts, top to bottom: the bill (subtotal, discounts,
 * GST, total), what is already settled, what is collected now and from which
 * source, and what is left over afterwards.
 */

import { inr, paymentLabel } from "@/components/pos/shared/pos-utils";
import { percentOf } from "./cart-helpers";
import GstRateSelect from "./gst-rate-select";

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

function Row({ label, value, tone = "", strong = false, hint }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "font-bold text-foreground" : ""}`}>
      <span className={strong ? "" : "text-muted-foreground"}>
        {label}
        {hint ? <span className="ml-1 text-[11px] font-normal text-muted-foreground">{hint}</span> : null}
      </span>
      <span className={`tabular-nums ${tone}`}>{value}</span>
    </div>
  );
}

/** Where the money comes from, as [{ key, label, amount, hint }]. */
export function paymentSources({
  chargeAmount,
  splitPayments,
  paymentMode,
  membership,
  membershipCredit,
  membershipPart,
  membershipRest,
  membershipCanOverdraw,
  restMethod,
}) {
  if (splitPayments?.length > 0) {
    return splitPayments.map((payment, index) => ({
      key: `split-${index}`,
      label: paymentLabel(payment.method),
      amount: round(payment.amount),
    }));
  }

  if (paymentMode === "membership" && membership) {
    const out = [{ key: "credit", label: "Membership credit", amount: round(membershipPart) }];

    if (membershipRest > 0.01) {
      out.push(
        restMethod === "membership" && membershipCanOverdraw
          ? { key: "overdraft", label: "Membership overdrawn", amount: round(membershipRest), danger: true }
          : { key: "rest", label: paymentLabel(restMethod || "cash"), amount: round(membershipRest) },
      );
    }

    return out;
  }

  return [{ key: paymentMode, label: paymentLabel(paymentMode || "upi"), amount: round(chargeAmount) }];
}

/* GST rate label: "5%", or "5% + 18%" when the bill mixes rates. */
function gstHintOf(pricing) {
  const rates = pricing.gstRates || [];
  if (rates.length > 1) return rates.map((entry) => `${entry.rate}%`).join(" + ");
  return `${rates.length === 1 ? rates[0].rate : Number(pricing.taxRate || 0)}%`;
}

/* On top: the subtotal only. GST sits at the bottom, next to the total it is charged on. */
export function BillLine({ pricing }) {
  return (
    <div className="rounded-xl bg-muted px-4 py-2.5 text-sm">
      <Row label="Subtotal" value={inr(pricing.subtotal)} tone="font-semibold text-foreground" />
    </div>
  );
}

/* At the bottom: what was taken off, then what is left to pay. */
export function PayTotal({ pricing, chargeAmount, collectedAmount = 0, isTopUp, onOpenDiscount, disabled, membershipPercent = 0, taxRate = 0, onTaxRateChange }) {
  const memberOff = Number(pricing.membershipDiscount || 0);
  const manualOff = Number(pricing.manualDiscount || 0);
  /* What GST is charged on: the bill after every discount. */
  const netAmount = round(Number(pricing.subtotal || 0) + Number(pricing.deliveryFee || 0) - memberOff - manualOff);

  return (
    <div className="space-y-1">
      {memberOff > 0 && (
        <Row
          label="Membership discount"
          hint={Number(membershipPercent) > 0 ? `${Number(membershipPercent)}%` : percentOf(memberOff, pricing.subtotal)}
          value={`-${inr(memberOff)}`}
          tone="text-success"
        />
      )}
      {(pricing.manualDiscount > 0 || onOpenDiscount) && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground">
            Discount
            {pricing.manualDiscount > 0 && (
              <span className="ml-1 text-[11px]">
                {percentOf(pricing.manualDiscount, Number(pricing.subtotal || 0) - Number(pricing.membershipDiscount || 0))}
              </span>
            )}
          </span>
          {onOpenDiscount ? (
            <button
              type="button"
              onClick={onOpenDiscount}
              disabled={disabled}
              className="font-semibold tabular-nums text-primary underline-offset-2 hover:underline disabled:opacity-50"
            >
              {pricing.manualDiscount > 0 ? `-${inr(pricing.manualDiscount)} (edit)` : "Add discount"}
            </button>
          ) : (
            <span className="tabular-nums text-success">-{inr(pricing.manualDiscount)}</span>
          )}
        </div>
      )}
      {memberOff + manualOff > 0 && <Row label="Net amount" value={inr(netAmount)} tone="font-semibold text-foreground" />}
      {onTaxRateChange && !pricing.gstApplied && !isTopUp ? (
        <div className="flex items-baseline justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            GST <GstRateSelect value={taxRate} onChange={onTaxRateChange} disabled={disabled} />
          </span>
          <span className="font-semibold tabular-nums text-foreground">{inr(pricing.taxAmount)}</span>
        </div>
      ) : (
        <Row label="GST" hint={`(@ ${gstHintOf(pricing)})`} value={inr(pricing.taxAmount)} tone="font-semibold text-foreground" />
      )}
      {pricing.pointsValue > 0 && <Row label="Points" value={`-${inr(pricing.pointsValue)}`} tone="text-success" />}
      {isTopUp && Number(collectedAmount) > 0.01 && (
        <Row label="Final amount" value={inr(pricing.total)} tone="font-semibold text-foreground" />
      )}
      {isTopUp && Number(collectedAmount) > 0.01 && (
        <Row label="Already paid" value={`-${inr(collectedAmount)}`} tone="text-success" />
      )}
      <div className="flex items-baseline justify-between pt-1">
        <span className="font-semibold text-foreground">Total to pay</span>
        <span className="text-2xl font-extrabold tabular-nums text-foreground">{inr(chargeAmount)}</span>
      </div>
    </div>
  );
}

/* One box under the payment choice: what pays, and what is left. */
export default function PaymentBreakdown({
  chargeAmount,
  paymentMode,
  membership,
  membershipCredit = 0,
  walletInfo,
  ...rest
}) {
  const sources = paymentSources({ chargeAmount, paymentMode, membership, membershipCredit, ...rest });
  const taken = round(sources.reduce((sum, line) => sum + line.amount, 0));
  const left = Math.max(0, round(chargeAmount - taken));
  const wallet = paymentMode === "wallet" && !rest.splitPayments?.length;

  const remaining = [];
  if (wallet && walletInfo) {
    remaining.push(["Wallet left", inr(Math.max(0, round(Number(walletInfo.balance || 0) - chargeAmount))), ""]);
  }
  if (left > 0.01) remaining.push(["Still due", inr(left), "font-bold text-danger"]);

  /* The membership credit is already on the cards above, so only the other sources are listed. */
  const shown = sources.filter((line) => line.key !== "credit");
  const showSources = sources.length > 1 && shown.length > 0;

  if (!showSources && remaining.length === 0) return null;

  return (
    <div className="space-y-1">
      {showSources &&
        shown.map((line) => (
          <Row
            key={line.key}
            label={line.label}
            value={inr(line.amount)}
            tone={line.danger ? "font-semibold text-danger" : "font-semibold text-foreground"}
          />
        ))}
      {remaining.length > 0 && (
        <div className={`space-y-1 ${showSources ? "border-t border-border pt-1" : ""}`}>
          {remaining.map(([label, value, tone]) => (
            <Row key={label} label={label} value={value} tone={tone} />
          ))}
        </div>
      )}
    </div>
  );
}
