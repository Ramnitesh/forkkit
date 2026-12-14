"use client";

import { cn } from "@/lib/utils";

/* A native dropdown with its label. `options` is a list of [value, text]. */
export default function SelectField({ label, value, onChange, options, ariaLabel, inline = false, className }) {
  return (
    <label className={cn(inline ? "flex items-center gap-2" : "block", className)}>
      {label && (
        <span
          className={cn(
            "text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
            inline ? "shrink-0" : "mb-1 block",
          )}
        >
          {label}
        </span>
      )}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel || label}
        className="h-11 w-full min-w-0 rounded-lg border border-border bg-muted px-2.5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
