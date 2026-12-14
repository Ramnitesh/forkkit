"use client";

import { Barcode, ArrowUpRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Label } from "@/components/ui/label";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createBarcode } from "./barcode";
import { EanBarcode } from "./ean-barcode";

export function BarcodeSection({ hasProductBarcode, f, setF, schema }) {
  return (
    <div className="rounded-xl border bg-neutral-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
            <Barcode className="h-4 w-4" />
          </span>
          <div>
            <Label>Barcode & label</Label>
            <p className="text-xs text-muted-foreground">
              Search, scan and print this product identifier.
            </p>
          </div>
        </div>
        {hasProductBarcode ? (
          <span className="rounded-full bg-white px-2 py-1 font-mono text-[10px] text-muted-foreground ring-1 ring-neutral-200">
            {f.barcode ? "Ready to print" : "Optional"}
          </span>
        ) : (
          <Link
            href={featureDetailsHref("productBarcode")}
            className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-primary ring-1 ring-primary/20 transition hover:bg-primary/5"
            title="See how Product Barcode helps"
          >
            Enable barcode feature
            <ArrowUpRight className="h-3 w-3 shrink-0" />
          </Link>
        )}
      </div>

      {hasProductBarcode && (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <Label className="text-xs">Barcode value</Label>
              <Input
                value={f.barcode}
                maxLength={64}
                placeholder="Enter barcode or generate one"
                className="font-mono"
                onChange={(e) => setF({ ...f, barcode: e.target.value })}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="self-end border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => setF({ ...f, barcode: createBarcode() })}
            >
              <RefreshCw className="mr-2 h-3.5 w-3.5" />
              Generate
            </Button>
          </div>

          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Label size</Label>
              <select
                value={f.labelConfig.format}
                onChange={(e) =>
                  setF({
                    ...f,
                    labelConfig: {
                      ...f.labelConfig,
                      format: e.target.value,
                    },
                  })
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm"
              >
                <option>50 × 25 mm</option>
                <option>38 × 25 mm</option>
                <option>100 × 50 mm</option>
              </select>
            </div>
            <div className="rounded-lg border bg-white px-3 py-2">
              <EanBarcode
                value={f.barcode}
                className="h-12 text-neutral-900"
              />
              {(f.labelConfig.showManufacturingDate ||
                f.labelConfig.showExpiryDate) && (
                <div className="mt-1 flex justify-between border-t pt-1 font-mono text-[9px] text-neutral-500">
                  {f.labelConfig.showManufacturingDate && (
                    <span>MFG: {f.manufacturingDate || "—"}</span>
                  )}
                  {f.labelConfig.showExpiryDate && (
                    <span>EXP: {f.expiryDate || "—"}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {[
              ["showName", "Product name"],
              ["showPrice", "Price"],
              ["showStock", "Stock"],
              ...(schema.showExpiryDates
                ? [
                    ["showManufacturingDate", "Manufacturing date"],
                    ["showExpiryDate", "Expiry date"],
                  ]
                : []),
            ].map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-1.5"
              >
                <input
                  type="checkbox"
                  checked={!!f.labelConfig[key]}
                  onChange={(e) =>
                    setF({
                      ...f,
                      labelConfig: {
                        ...f.labelConfig,
                        [key]: e.target.checked,
                      },
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
