"use client";

import { inr } from "@/components/pos/shared/pos-utils";
import { percentOf } from "./cart-helpers";

const when = (value) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/* How the bill was made up and paid, in order: amount, discounts, tax, total, then the payments and what is left. */
export default function PaymentHistory({ lines, due, pricing = {}, membership = null }) {
  if (!lines.length) return null;

  const subtotal = Number(pricing.subtotal || 0);
  const memberDiscount = Number(pricing.membershipDiscount || 0);
  const manualDiscount = Number(pricing.manualDiscount || 0);
  const delivery = Number(pricing.deliveryFee || 0);
  const planPercent = Number(membership?.discountPercent || 0);
  const memberPercent = planPercent > 0 ? `${planPercent}%` : percentOf(memberDiscount, subtotal);

  const rows = [
    ["subtotal", "Subtotal", inr(subtotal), ""],
    delivery > 0 && ["delivery", "Delivery", inr(delivery), ""],
    memberDiscount > 0 && ["member", `Membership discount${memberPercent ? ` (${memberPercent})` : ""}`, `-${inr(memberDiscount)}`, "text-success"],
    manualDiscount > 0 && [
      "manual",
      `Discount${percentOf(manualDiscount, subtotal - memberDiscount) ? ` (${percentOf(manualDiscount, subtotal - memberDiscount)})` : ""}`,
      `-${inr(manualDiscount)}`,
      "text-success",
    ],
    ["gst", "GST", inr(pricing.taxAmount || 0), ""],
    ["total", "Total", inr(pricing.total || 0), "font-bold"],
  ].filter(Boolean);

  return (
    <div className="max-h-48 overflow-y-auto border-t border-border px-3 py-1.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Payment history</p>
      {memberDiscount > 0 && membership && (
        <p className="mt-0.5 text-[11px] font-semibold text-foreground">
          Membership used: {membership.planName}
          <span className="font-normal text-muted-foreground">
            {` · ${membership.isShared ? `Shared${membership.groupName ? ` · ${membership.groupName}` : ""}` : "Individual"}`}
            {planPercent > 0 ? ` · ${planPercent}% off` : ""}
          </span>
        </p>
      )}
      <ul className="mt-0.5 space-y-0.5 text-[11px]">
        {rows.map(([key, label, value, tone]) => (
          <li key={key} className="flex items-baseline justify-between gap-2">
            <span className="text-muted-foreground">{label}</span>
            <span className={`font-semibold tabular-nums text-foreground ${tone}`}>{value}</span>
          </li>
        ))}
        <li className="border-t border-dashed border-border pt-0.5" aria-hidden="true" />
        {lines.map((line) => (
          <li key={line.key} className="flex items-baseline justify-between gap-2">
            <span className="text-muted-foreground">
              {line.label}
              {line.at ? <span className="ml-1.5 text-[10px] opacity-70">{when(line.at)}</span> : null}
            </span>
            <span className="font-semibold tabular-nums text-foreground">{inr(line.amount)}</span>
          </li>
        ))}
        {due > 0 && (
          <li className="flex justify-between gap-2 border-t border-dashed border-border pt-0.5 font-bold text-danger">
            <span>Balance due</span>
            <span className="tabular-nums">{inr(due)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}
