"use client";

/*
 * The money on one membership as bars, each amount in the colour of its bar.
 * A solo plan is one bar over the plan price. A shared plan adds a bar, below the
 * customer's own, for how the group has funded the plan.
 */

import { inr } from "./format";

const TONES = {
  left: { bar: "bg-success", text: "text-success" },
  used: { bar: "bg-warning", text: "text-warning" },
  due: { bar: "bg-danger/30", text: "text-danger" },
  you: { bar: "bg-primary", text: "text-primary" },
  others: { bar: "bg-primary/35", text: "text-primary/70" },
};

const num = (value) => Math.max(0, Number(value) || 0);

function Bar({ parts, total }) {
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label="Breakdown">
      {parts.map(([tone, value]) =>
        total > 0 && value > 0 ? (
          <div key={tone} className={TONES[tone].bar} style={{ width: `${(value / total) * 100}%` }} />
        ) : null,
      )}
    </div>
  );
}

function Legend({ items }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items
        .filter(([, , value]) => value > 0)
        .map(([tone, label, value]) => (
          <li key={tone} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${TONES[tone].bar}`} />
            <span className="text-muted-foreground">{label}</span>
            <span className={`font-semibold tabular-nums ${TONES[tone].text}`}>{inr(value)}</span>
          </li>
        ))}
    </ul>
  );
}

export function CreditBars({ membership: m, shared }) {
  const paid = num(m.amountPaid);
  const used = Math.min(num(m.discountReceived), paid);
  const left = num(m.remaining);
  const overdrawn = num(m.overdrawn);

  /* What the bar is out of: the plan price, or the member's own agreed share. */
  const planPrice = num(m.planPrice) || num(m.pricePaid);
  const own = Math.max(num(m.pricePaid), paid);
  const soloDue = Math.max(own - paid, 0);

  const groupDue = num(m.groupDue);
  const funded = Math.max(planPrice - groupDue, paid);
  const others = Math.max(funded - paid, 0);

  return (
    <div className="mt-3 rounded-lg border border-border/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Membership credit left</p>
          <p className={`text-2xl font-bold tabular-nums ${TONES.left.text}`}>{inr(left)}</p>
          {overdrawn > 0 && <p className="text-xs font-semibold text-danger">Overdrawn {inr(overdrawn)}</p>}
        </div>
        <p className="shrink-0 text-right text-xs text-muted-foreground">
          {shared ? "Share paid" : "Paid"} <span className="font-semibold text-foreground">{inr(paid)}</span>
          {!shared && own > 0 ? ` of ${inr(own)}` : ""}
        </p>
      </div>

      <div className="mt-3">
        <p className="mb-1 flex justify-between gap-2 text-[11px] font-semibold text-foreground">
          <span>{shared ? "Customer credit" : "Plan credit"}</span>
          <span className="font-normal text-muted-foreground">{shared ? `Paid ${inr(paid)}` : `Plan price ${inr(own)}`}</span>
        </p>
        <Bar
          total={shared ? paid : own}
          parts={[["left", left], ["used", used], ...(shared ? [] : [["due", soloDue]])]}
        />
        <Legend items={[["left", "Credit left", left], ["used", "Used", used], ...(shared ? [] : [["due", "Due", soloDue]])]} />
      </div>

      {shared && planPrice > 0 && (
        <div className="mt-3">
          <p className="mb-1 flex justify-between gap-2 text-[11px] font-semibold text-foreground">
            <span>Group funding (all members)</span>
            <span className="font-normal text-muted-foreground">Plan price {inr(planPrice)}</span>
          </p>
          <Bar total={Math.max(planPrice, funded)} parts={[["you", paid], ["others", others]]} />
          <Legend items={[["you", "This customer paid", paid], ["others", "Other members paid", others], ["due", "Still to fund", groupDue]]} />
        </div>
      )}

    </div>
  );
}
