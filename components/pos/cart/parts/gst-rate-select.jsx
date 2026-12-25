"use client";

import { ChevronDown } from "lucide-react";

/* The GST rate picker, for a business whose tax is not worked out per item. */
export default function GstRateSelect({ value, onChange, disabled }) {
  return (
    <span className="relative inline-flex h-5 items-center">
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-5 min-h-0 appearance-none rounded border border-border bg-card pl-1 pr-3.5 text-[11px] font-semibold leading-none text-foreground outline-none focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
        aria-label="GST rate"
      >
        {[0, 5, 12, 18, 28].map((rate) => (
          <option key={rate} value={rate}>
            {rate}%
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0.5 top-1/2 h-2 w-2 -translate-y-1/2 text-muted-foreground/60" />
    </span>
  );
}
