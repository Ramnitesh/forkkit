"use client";

import { CalendarClock } from "lucide-react";

/* Dine in / pickup / delivery switch. */
export default function ModeStrip({
  posConfig,
  onModeChange,
  bookingRecord,
  availableModes,
  mode,
  lockEdits,
  supportsDelivery,
}) {
  return (
    posConfig?.showModes !== false && onModeChange && (
      <div className="mt-1.5 flex h-8 items-center rounded-xl border border-border bg-muted p-0.5 sm:mt-2">
        {bookingRecord ? (
          <span className="flex h-full items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[10px] font-semibold text-primary-foreground shadow-none">
            <CalendarClock className="h-3.5 w-3.5" />
            Reservation
          </span>
        ) : (
          availableModes.map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            const disabled =
              lockEdits ||
              (item.id === "delivery" && supportsDelivery === false);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                disabled={disabled}
                className={`flex h-full flex-1 items-center justify-center gap-1 rounded-lg px-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 sm:gap-1.5 sm:px-2 ${
                  active
                    ? "bg-primary text-primary-foreground shadow-none"
                    : "text-muted-foreground hover:text-muted-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })
        )}
      </div>
    )
  );
}
