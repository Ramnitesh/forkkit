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
        <div className="hidden gap-1 sm:flex">
          {suggestions.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => onTenderChange(String(amount))}
              className={`flex-1 rounded-md border px-1 py-1 text-[9px] font-semibold transition ${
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
            className="h-8 rounded-lg text-xs"
            placeholder="Cash received"
          />
          {change > 0 && (
            <span className="whitespace-nowrap rounded-lg bg-success-surface px-2 py-1.5 text-[10px] font-bold text-success">
              Change {inr(change)}
            </span>
          )}
        </div>
      </div>
    ) : null
  );
}
