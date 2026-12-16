"use client";

import { inr } from "@/components/pos/shared/pos-utils";

const when = (value) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/* How the bill has been paid so far, and what is left. */
export default function PaymentHistory({ lines, due }) {
  if (!lines.length) return null;

  return (
    <div className="max-h-28 overflow-y-auto border-t border-border px-3 py-1.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        Payment history
      </p>
      <ul className="mt-0.5 space-y-0.5 text-[11px]">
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
