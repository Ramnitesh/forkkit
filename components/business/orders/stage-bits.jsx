"use client";

import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

/**
 * Right-edge chevron on a workflow card. Shared by the main stepper and the
 * per-resource booking pipeline; always uses the step's own color.
 */
export function StageStepArrow({ theme }) {
  return (
    <div
      className={`absolute -right-3 top-1/2 z-20 -translate-y-1/2 ${theme.arrow}`}
    >
      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
        <path
          clipRule="evenodd"
          d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
          fillRule="evenodd"
        />
      </svg>
    </div>
  );
}

// ============================================================
// COMPONENT
// ============================================================

/**
 * Advisory staff-availability banner. Shows green when the slot is
 * clear, amber when there are reasons the staff member is busy or
 * unshifted (warn-and-allow - the caller chooses whether to save).
 */
export function AvailabilityWarning({ availability, checking, compact = false }) {
  if (checking) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Checking staff availability…
      </div>
    );
  }

  if (!availability) return null;

  if (availability.available) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-surface px-3 py-2 text-xs text-success">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Staff member is available at this time.
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs text-warning-foreground ${compact ? "" : ""}`}
    >
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Staff member may be unavailable
      </div>

      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {(availability.reasons || []).map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      {!compact && (
        <div className="mt-1 text-[11px] text-warning-foreground/80">
          You can still save - this is a heads-up, not a block.
        </div>
      )}
    </div>
  );
}
