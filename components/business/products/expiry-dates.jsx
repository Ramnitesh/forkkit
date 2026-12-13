"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export function ExpiryDates({ hasProductBarcode, f, setF }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
      <div className="mb-3">
        <Label>Product dates</Label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {hasProductBarcode
            ? "These dates will be available when printing the product label."
            : "These dates are used for expiry tracking."}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">Manufacturing date</Label>
          <Input
            type="date"
            value={f.manufacturingDate}
            onChange={(e) =>
              setF({ ...f, manufacturingDate: e.target.value })
            }
          />
        </div>
        <div>
          <Label className="text-xs">Expiry date</Label>
          <Input
            type="date"
            min={f.manufacturingDate || undefined}
            value={f.expiryDate}
            onChange={(e) => setF({ ...f, expiryDate: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
