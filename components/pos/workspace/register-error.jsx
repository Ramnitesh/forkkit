"use client";

import { Button } from "@/components/ui/button";

export function RegisterError({ loadError, exit }) {
  return (
    <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-none">
      <p className="text-sm font-bold text-foreground">
        Register could not open
      </p>
      <p className="mt-2 text-xs text-muted-foreground">{loadError}</p>
      <div className="mt-4 flex justify-center gap-2">
        <Button type="button" variant="outline" onClick={exit}>
          Back
        </Button>
        <Button type="button" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    </div>
  );
}
