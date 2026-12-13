"use client";

import { Button } from "@/components/ui/button";

export function RegisterDenied({ exit }) {
  return (
    <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-none">
      <p className="text-sm font-bold text-foreground">
        POS access required
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Ask an owner or manager for permission to use orders and products.
      </p>
      <Button
        className="mt-4"
        type="button"
        variant="secondary"
        onClick={exit}
      >
        Back to orders
      </Button>
    </div>
  );
}
