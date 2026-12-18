"use client";

/* Which membership pays, when the customer has more than one. */

import { Check, Crown } from "lucide-react";

import { inr } from "@/components/pos/shared/pos-utils";

const until = (value) => {
  const date = value ? new Date(value) : null;

  return date && !Number.isNaN(date.getTime())
    ? `till ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
    : "no expiry";
};

/* `choices` are rankMemberships() results, best first. */
export default function MembershipChoices({ choices, selectedId, onSelect, disabled, selectedPays = 0 }) {
  /* What this collection takes: shown for the chosen card only. */
  const paysFor = (membership) =>
    membership.id === selectedId ? selectedPays : 0;

  return (
    <div role="radiogroup" aria-label="Membership to use" className="space-y-2">
      <p className="text-xs font-semibold text-foreground">Membership to use</p>
      {choices.map(({ membership, usable, reason }, index) => {
        const selected = membership.id === selectedId;

        return (
          <button
            key={membership.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || !usable}
            onClick={() => onSelect(membership.id)}
            className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
              selected ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/30"
            }`}
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              {selected ? <Check className="h-4 w-4" /> : <Crown className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-foreground">{membership.planName}</span>
                {index === 0 && usable && (
                  <span className="shrink-0 rounded-full bg-success-surface px-1.5 py-0.5 text-[10px] font-semibold text-success">
                    Best
                  </span>
                )}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {membership.isShared ? `Shared${membership.groupName ? ` · ${membership.groupName}` : ""}` : "Individual"}
                {` · ${membership.discountPercent}% off · ${until(membership.expiresAt)}`}
              </span>
              {!usable && <span className="block text-xs text-danger">{reason}</span>}
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-sm font-bold tabular-nums text-foreground">{inr(membership.remaining)}</span>
              <span className="block text-[11px] text-muted-foreground">credit</span>
              {Number(membership.overdrawn) > 0 && (
                <span className="block text-[11px] font-semibold text-danger">{inr(membership.overdrawn)} overdrawn</span>
              )}
              {paysFor(membership) > 0 && (
                <span className="block text-[11px] text-muted-foreground">
                  {inr(Math.max(0, membership.remaining - paysFor(membership)))} after
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
