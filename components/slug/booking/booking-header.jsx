"use client";

import { ArrowLeft } from "lucide-react";
import { toDisplayName } from "@/lib/core/display-name";

export function BookingHeader({ handleBack, t, config }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <button
        type="button"
        onClick={handleBack}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
        aria-label="Go back"
      >
        <ArrowLeft size={19} />
      </button>

      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-neutral-500">
          {toDisplayName(t.name) || "Business"}
        </p>

        <h1 className="truncate text-xl font-bold text-neutral-900">
          {config.title}
        </h1>
      </div>
    </div>
  );
}
