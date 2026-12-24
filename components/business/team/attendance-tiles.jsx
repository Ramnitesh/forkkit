"use client";

import { Loader2, LogIn, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/* One tile that is also the button: its name on top, and once done, the time below it. */
function Tile({ icon: Icon, label, time, onClick, disabled, busy, primary }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={cn(
        "flex min-h-[4.5rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border px-3 py-2 text-center transition active:scale-[0.98] disabled:cursor-not-allowed",
        time
          ? "border-success/30 bg-success-surface text-success"
          : primary
            ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
            : "border-border bg-muted text-muted-foreground opacity-70",
      )}
    >
      <span className="flex items-center gap-1.5 text-sm font-semibold">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
        {label}
      </span>
      {time && <span className="text-lg font-bold tabular-nums leading-tight">{time}</span>}
    </button>
  );
}

/*
 * Check in and Check out as two button tiles. Checking in turns its tile green with the time below;
 * Check out opens once checked in and does the same. With a fingerprint device they only show the times.
 */
export default function AttendanceTiles({ today, busy, onCheck, readOnly = false, className }) {
  const checkedIn = Boolean(today?.checkIn);
  const checkedOut = Boolean(today?.checkOut);

  return (
    <div className={cn("flex gap-2", className)}>
      <Tile
        icon={LogIn}
        label={checkedIn ? "Checked in" : "Check in"}
        time={today?.checkIn}
        busy={busy === "checkIn"}
        disabled={readOnly || checkedIn}
        primary={!checkedIn}
        onClick={() => onCheck("checkIn")}
      />
      <Tile
        icon={LogOut}
        label={checkedOut ? "Checked out" : "Check out"}
        time={today?.checkOut}
        busy={busy === "checkOut"}
        disabled={readOnly || !checkedIn || checkedOut}
        primary={checkedIn && !checkedOut}
        onClick={() => onCheck("checkOut")}
      />
    </div>
  );
}
