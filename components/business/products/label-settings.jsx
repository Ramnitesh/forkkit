"use client";

import { CheckCircle2 } from "lucide-react";
import {
  labelDimensions,
  labelPreviewWidth,
  labelPreviewHeight,
  isCompactLabel,
} from "./label-format";
import { skuFor, inr } from "./product-codes";
import { EanBarcode } from "./ean-barcode";
import { barcodeFor } from "./barcode";

export function LabelSettings({
  printMedia,
  labelFormat,
  labelFields,
  t,
  labelProduct,
  items,
  cats,
  labelQuantity,
}) {
  return (
    <div className="relative border-t bg-gradient-to-b from-neutral-50 to-white p-6 md:border-l md:border-t-0">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
          Live WYSIWYG Preview
        </p>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          {printMedia === "thermal" ? "Thermal sticker" : "A4 sheet"}
        </span>
      </div>

      <div className="mt-5 flex justify-center">
        <div>
          <div className="mb-2 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Actual label size</span>
            <span className="font-mono font-semibold text-neutral-700">
              {labelDimensions(labelFormat)}
            </span>
          </div>
          <div
            className="relative flex flex-col overflow-hidden rounded-lg border-2 border-dashed border-neutral-300 bg-white p-1.5 shadow-sm"
            style={{
              width: `${labelPreviewWidth(labelFormat)}px`,
              height: `${labelPreviewHeight(labelFormat)}px`,
            }}
          >
            <div className="flex items-center justify-between gap-1 border-b pb-1">
              <span className="truncate text-[8px] font-black uppercase tracking-wide text-neutral-900">
                {labelFields.store
                  ? t?.name || "YOUR STORE"
                  : "PRODUCT LABEL"}
              </span>
              {labelFields.sku && (
                <span className="shrink-0 text-[7px] font-mono text-neutral-400">
                  SKU: {skuFor(labelProduct || items[0] || {}, cats)}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-start justify-between gap-1">
              <div className="min-w-0">
                {labelFields.name && (
                  <p className="truncate text-[9px] font-bold text-neutral-900">
                    {labelProduct?.name ||
                      items[0]?.name ||
                      "Sample Product"}
                  </p>
                )}
                {labelFields.diet && (
                  <p className="text-[7px] text-neutral-500">
                    {labelProduct?.diet === "nonveg"
                      ? "Non-vegetarian"
                      : "Vegetarian"}
                  </p>
                )}
              </div>
              <div className="text-right">
                {labelFields.price && (
                  <p className="text-[9px] font-black text-neutral-900">
                    {inr(
                      labelProduct?.discountPrice ||
                        labelProduct?.price ||
                        items[0]?.discountPrice ||
                        items[0]?.price ||
                        199,
                    )}
                  </p>
                )}
              </div>
            </div>
            {labelFields.barcode && (
              <div className="my-0.5 rounded bg-neutral-50 py-0.5 text-center">
                <EanBarcode
                  value={barcodeFor(labelProduct || items[0])}
                  className={`${isCompactLabel(labelFormat) ? "h-8" : "h-9"} text-neutral-900`}
                />
              </div>
            )}
            {(labelFields.manufacturingDate ||
              labelFields.expiryDate) && (
              <div className="mt-auto flex items-center justify-between gap-1 border-t pt-1 text-[7px]">
                {labelFields.manufacturingDate && (
                  <span className="truncate font-mono text-neutral-500">
                    MFG: {labelProduct?.manufacturingDate || "—"}
                  </span>
                )}
                {labelFields.expiryDate && (
                  <span className="truncate font-semibold text-rose-600">
                    EXP: {labelProduct?.expiryDate || "—"}
                  </span>
                )}
              </div>
            )}
          </div>
          <p className="mt-2 text-center text-[9px] text-muted-foreground">
            Preview scale: 4 px = 1 mm
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-2 text-center">
        <p className="text-[11px] font-semibold text-neutral-700">
          {labelFormat} • Adhesive Label Stock
        </p>
        <p className="text-[10px] text-muted-foreground">
          {printMedia === "thermal"
            ? "All labels print in one continuous roll. Choose Actual size / 100% scale in the print dialog."
            : "Labels will be arranged across an A4 sheet."}
        </p>
      </div>

      <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-medium text-emerald-700">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5" /> Zebra/TSC ready •{" "}
          {labelQuantity} label{labelQuantity !== 1 ? "s" : ""}
        </span>
      </div>
    </div>
  );
}
