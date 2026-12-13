"use client";

import { Input } from "@/components/ui/input";

export const Required = () => <span className="ml-1 text-danger">*</span>;

export function SettingsTimeInput({
  value,
  className = "",
  inputClassName = "",
  ...props
}) {
  const isEmpty = !value;

  return (
    <div className={`relative w-full min-w-0 max-w-full ${className}`}>
      {isEmpty && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1.5 z-10 flex items-center text-base text-slate-400 sm:left-3 sm:text-sm"
        >
          --:-- --
        </span>
      )}
      <Input
        {...props}
        type="time"
        value={value || ""}
        className={`settings-time-input h-9 min-w-0 max-w-full px-1.5 py-1 text-base sm:h-10 sm:px-3 sm:py-2 sm:text-sm ${isEmpty ? "settings-time-input-empty text-transparent" : ""} ${inputClassName}`}
      />
    </div>
  );
}
