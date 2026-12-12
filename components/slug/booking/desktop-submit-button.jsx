"use client";

import { CalendarDays } from "lucide-react";
import { getReadableTextColor } from "@/lib/utils";

export function DesktopSubmitButton({ placing, serviceCombinationUnavailable, t }) {
  return (
    <button
      type="submit"
      disabled={placing || serviceCombinationUnavailable}
      className="hidden w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-sm font-bold shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 md:flex bg-primary text-primary-foreground hover:bg-primary/90"
      style={{
        backgroundColor: getReadableTextColor(
          t.primaryColor || "#111827",
        ),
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
  );
}
