"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import FilterChips from "@/components/common/filter-chips";
import SelectField from "@/components/common/select-field";
import { DATE_PRESETS, customRange, describeDateRange, rangeDays, resolveDatePreset } from "@/components/business/orders/date-range";

/*
 * The one way to filter by day: Today, Yesterday, 7 days, This month, Last month, All time, or a
 * custom From - To. `value` is { key, from, to } (from inclusive, to exclusive, UTC instants) and
 * onChange gets the same shape. A custom range is only reported once both dates are picked.
 *
 * presets: optional list of preset keys to offer. variant "chips" (default) is a row of chips; "select" is one dropdown, for inside a filter panel.
 */
export default function DateRangeFilter({ value, onChange, variant = "chips", label = "Date range", presets = null }) {
  const [custom, setCustom] = useState(value?.key === "custom");
  const days = rangeDays(value?.key === "custom" ? value.from : null, value?.key === "custom" ? value.to : null);
  const [draft, setDraft] = useState(days);

  const choose = (key) => {
    if (key === "custom") {
      setCustom(true);
      setDraft(rangeDays(value?.from, value?.to));
      return;
    }

    setCustom(false);
    onChange({ key, ...resolveDatePreset(key) });
  };

  const setDay = (edge, day) => {
    const next = { ...draft, [edge]: day };
    const range = customRange(next.from, next.to);

    setDraft(next);
    if (range) onChange({ key: "custom", ...range });
  };

  const selected = custom ? "custom" : value?.key || "all";
  /* `presets` limits the ready-made choices to those keys (a list that cannot be "all time"). */
  const options = [...DATE_PRESETS.filter((preset) => !presets || presets.includes(preset.key)).map((preset) => [preset.key, preset.label]), ["custom", "Custom range"]];
  const invalid = Boolean(draft.from && draft.to && !customRange(draft.from, draft.to));

  return (
    <div className="space-y-2">
      {variant === "select" ? (
        <SelectField label={label} ariaLabel={label} value={selected} onChange={choose} options={options} />
      ) : (
        <FilterChips label={label} value={selected} onChange={choose} options={options} />
      )}

      {custom && (
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" aria-label="From date" value={draft.from} max={draft.to || undefined} onChange={(event) => setDay("from", event.target.value)} className="h-9 w-40" />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" aria-label="To date" value={draft.to} min={draft.from || undefined} onChange={(event) => setDay("to", event.target.value)} className="h-9 w-40" />
          {invalid && <span className="text-xs text-danger">The end date is before the start.</span>}
        </div>
      )}

      {variant === "select" && value?.key && value.key !== "all" && (
        <p className="text-[11px] text-muted-foreground">{describeDateRange(value.from, value.to)}</p>
      )}
    </div>
  );
}
