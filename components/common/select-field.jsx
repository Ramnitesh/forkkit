"use client";

import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/*
 * A native dropdown with its label. `options` is a list of [value, text].
 * `form` matches the text fields; without it, it matches the search toolbar.
 */
export default function SelectField({ label, value, onChange, options, ariaLabel, inline = false, form = false, disabled, className }) {
  return (
    <label className={cn(inline ? "flex items-center gap-2" : "block", className)}>
      {label && (
        <span
          className={cn(
            form ? "text-sm font-medium leading-none text-foreground" : "text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
            inline ? "shrink-0" : form ? "mb-2 block" : "mb-1 block",
          )}
        >
          {label}
        </span>
      )}
      <span className={cn("relative block", inline && "min-w-0 flex-1")}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel || label}
        disabled={disabled}
        className={cn(
          "w-full min-w-0 appearance-none truncate rounded-lg border border-border pl-3 pr-9 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60",
          form ? "h-10 bg-card" : "h-10 bg-muted font-medium",
        )}
      >
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      </span>
    </label>
  );
}
