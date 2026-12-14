"use client";

import { CalendarDays } from "lucide-react";
import { getReadableTextColor } from "@/lib/utils";

export function MobileSubmitBar({ placing, serviceCombinationUnavailable, t }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden">
      <button
        type="submit"
        form="booking-form"
        disabled={placing || serviceCombinationUnavailable}
        className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-sm font-bold shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 bg-primary text-primary-foreground hover:bg-primary/90"
        style={{
          backgroundColor: getReadableTextColor(t.primaryColor || "#111827"),
        }}
      >
        {serviceCombinationUnavailable ? (
          "Combination unavailable"
        ) : placing ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            Confirming...
          </>
        ) : (
          <>
            <CalendarDays size={18} />
            Confirm Booking
          </>
        )}
      </button>
    </div>
  );
}
