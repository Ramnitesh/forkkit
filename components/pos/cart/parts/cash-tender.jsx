"use client";

import { Input } from "@/components/ui/input";
import { inr } from "@/components/pos/shared/pos-utils";

/* Quick amounts, cash received and change. */
export default function CashTender({
  paymentMode,
  isCancelledDraft,
  suggestions,
  exactCash,
  tender,
  onTenderChange,
  change,
}) {
  return (
    paymentMode === "cash" && !isCancelledDraft ? (
      <div className="space-y-1 sm:space-y-1.5">
        <div className="flex gap-1">
          {suggestions.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => onTenderChange(String(amount))}
              className={`flex-1 rounded-md border px-1 py-2 text-xs font-semibold transition ${
                Number(tender) === amount ||
                (tender === "" && amount === exactCash)
                  ? "border-primary/30 bg-primary/5 text-primary"
                  : "border-border bg-card text-muted-foreground hover:border-primary/20"
              }`}
            >
              {amount === exactCash ? "Exact" : `₹${amount}`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={tender}
            onChange={(event) =>
              onTenderChange(event.target.value)
            }
            className="h-11 rounded-lg text-sm"
            placeholder="Cash received"
          />
          {change > 0 && (
            <span className="whitespace-nowrap rounded-lg bg-success-surface px-2 py-1.5 text-xs font-bold text-success">
              Change {inr(change)}
            </span>
          )}
        </div>
      </div>
    ) : null
  );
}
