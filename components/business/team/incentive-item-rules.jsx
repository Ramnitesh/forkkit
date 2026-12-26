"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SearchInput from "@/components/common/search-input";
import SelectField from "@/components/common/select-field";
import useIncentiveItems from "@/components/business/team/use-incentive-items";

const MATCHES_SHOWN = 12;
const TYPES = [
  ["fixed", "₹ per unit sold"],
  ["percent", "% of the sale"],
];

/* Per-item incentive: pick products or categories and give each an amount or a percent. No target. */
export default function IncentiveItemRules({ rules, onChange }) {
  const items = useIncentiveItems();
  const [query, setQuery] = useState("");

  if (!items) return <p className="text-xs text-muted-foreground">Loading products…</p>;

  const nameOf = (rule) =>
    (rule.kind === "category" ? items.categories : items.products).find((entry) => entry.id === rule.id)?.name || "Removed item";
  const taken = new Set(rules.map((rule) => `${rule.kind}:${rule.id}`));
  const term = query.trim().toLowerCase();
  const matches = term
    ? [
        ...items.categories.map((entry) => ({ kind: "category", id: entry.id, name: entry.name })),
        ...items.products.map((entry) => ({ kind: "product", id: entry.id, name: entry.name })),
      ]
        .filter((entry) => !taken.has(`${entry.kind}:${entry.id}`) && String(entry.name || "").toLowerCase().includes(term))
        .slice(0, MATCHES_SHOWN)
    : [];

  const update = (index, patch) => onChange(rules.map((rule, position) => (position === index ? { ...rule, ...patch } : rule)));

  return (
    <div className="space-y-3">
      {rules.length > 0 && (
        <div className="space-y-2">
          {rules.map((rule, index) => (
            <div key={`${rule.kind}:${rule.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_11rem_7rem_auto]">
              <p className="min-w-0 truncate text-sm font-medium text-foreground">
                {nameOf(rule)}
                {rule.kind === "category" && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">category</span>}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-muted-foreground sm:order-last"
                onClick={() => onChange(rules.filter((_, position) => position !== index))}
                aria-label="Remove item"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
              <SelectField value={rule.type} onChange={(value) => update(index, { type: value })} options={TYPES} ariaLabel="Incentive type" form className="[&_select]:h-9" />
              <Input
                type="number"
                min="0"
                max={rule.type === "percent" ? 100 : undefined}
                inputMode="decimal"
                placeholder={rule.type === "percent" ? "%" : "₹"}
                value={rule.value}
                onChange={(event) => update(index, { value: event.target.value })}
                className="h-9"
                aria-label="Incentive amount"
              />
            </div>
          ))}
        </div>
      )}

      <div>
        <SearchInput value={query} onChange={setQuery} placeholder="Search a product or category to add" label="Add a product or category" />
        {term && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {matches.map((entry) => (
              <button
                key={`${entry.kind}:${entry.id}`}
                type="button"
                onClick={() => {
                  onChange([...rules, { kind: entry.kind, id: entry.id, type: "fixed", value: "" }]);
                  setQuery("");
                }}
                className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium hover:bg-muted/70"
              >
                + {entry.name}
                {entry.kind === "category" ? " (category)" : ""}
              </button>
            ))}
            {!matches.length && <p className="text-xs text-muted-foreground">No matches.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
