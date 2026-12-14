"use client";

import { useMemo } from "react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Package, Barcode, Minus, Plus, Printer, Copy, Edit, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { skuFor, inr } from "./product-codes";

/* =========================================================
   PRODUCT / SERVICE ROW
========================================================= */
export function ProductRow({
  p,
  onEdit,
  onCopy,
  onDelete,
  salonMode,
  hasProductBarcode = false,
  cats = [],
  stockMode,
  onAdjustStock,
  onPrint,
  adjusting = false,
}) {
  const sku = useMemo(() => skuFor(p, cats), [p, cats]);
  const isTracked =
    stockMode && p.stockQty !== null && p.stockQty !== undefined;
  const qty = isTracked ? Math.max(0, Number(p.stockQty) || 0) : 0;
  const outOfStock = isTracked && qty <= 0;
  const lowStock = isTracked && qty > 0 && qty <= 3;

  const copyToClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Failed to copy");
    }
  };

  const price = inr(p.discountPrice || p.price);
  const oldPrice = p.discountPrice ? inr(p.price) : null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.985 }}
    >
      <Card
        className={`overflow-hidden border-neutral-200/80 px-2.5 py-2 shadow-none transition hover:bg-neutral-50/60 sm:px-3 ${
          outOfStock ? "bg-neutral-50/60" : "bg-white"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-neutral-100 ring-1 ring-black/5 sm:h-11 sm:w-11">
            {p.images?.[0] ? (
              <img
                src={p.images[0]}
                alt={p.name || (salonMode ? "Service" : "Product")}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className={`h-full w-full object-cover ${outOfStock ? "opacity-40 grayscale" : ""}`}
              />
            ) : (
              <div className="grid h-full w-full place-items-center text-neutral-300">
                <Package className="h-4 w-4" />
              </div>
            )}
            {outOfStock && (
              <span className="absolute inset-x-0 bottom-0 bg-black/60 py-px text-center text-[7px] font-bold uppercase leading-tight text-white">
                Out
              </span>
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1">
                {p.veg === true ? (
                  <span
                    className="mt-px grid h-3.5 w-3.5 shrink-0 place-items-center rounded-sm border border-emerald-600"
                    title="Vegetarian"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  </span>
                ) : p.veg === false ? (
                  <span
                    className="mt-px grid h-3.5 w-3.5 shrink-0 place-items-center rounded-sm border border-rose-600"
                    title="Non-Vegetarian"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
                  </span>
                ) : null}
                <p
                  className="truncate text-[13px] font-semibold leading-5 text-neutral-900"
                  title={p.name}
                >
                  {p.name}
                </p>
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4 text-muted-foreground">
                <span className="font-mono text-[10px] text-neutral-500">
                  {sku}
                </span>
                {isTracked && (
                  <span
                    className={
                      outOfStock
                        ? "font-medium text-rose-600"
                        : lowStock
                          ? "font-medium text-amber-600"
                          : "text-neutral-500"
                    }
                  >
                    • {outOfStock ? "Out of stock" : `${qty} in stock`}
                  </span>
                )}
                {p.available === false && (
                  <span className="font-medium text-rose-600">
                    • Unavailable
                  </span>
                )}
                {p.variants?.length > 0 && (
                  <span className="text-neutral-500">
                    • {p.variants.length} var
                  </span>
                )}
                {p.addons?.length > 0 && (
                  <span className="text-neutral-500">
                    • {p.addons.length} add-on
                  </span>
                )}
              </div>

              {hasProductBarcode && p.barcode ? (
                <button
                  type="button"
                  onClick={() => copyToClipboard(p.barcode)}
                  className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[10px] font-mono text-neutral-400 hover:text-neutral-700"
                  title="Copy barcode"
                >
                  <Barcode className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[140px] sm:max-w-[220px]">
                    {p.barcode}
                  </span>
                </button>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <div className="flex items-center gap-2">
                <div className="shrink-0 text-right">
                  <div className="text-[13px] font-semibold leading-5 text-neutral-900">
                    {price}
                  </div>
                  {oldPrice && (
                    <div className="text-[10px] leading-4 text-neutral-400 line-through">
                      {oldPrice}
                    </div>
                  )}
                </div>

                {isTracked && (
                  <div className="flex shrink-0 items-center rounded-md border border-neutral-200 bg-white">
                    <button
                      type="button"
                      disabled={adjusting}
                      onClick={() => onAdjustStock?.(p, Math.max(0, qty - 1))}
                      className="grid h-7 w-7 place-items-center text-neutral-500 transition hover:bg-neutral-50 disabled:opacity-40"
                      aria-label={`Decrease stock for ${p.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`min-w-[1.5rem] px-0.5 text-center text-xs font-semibold ${
                        outOfStock
                          ? "text-rose-600"
                          : lowStock
                            ? "text-amber-600"
                            : "text-neutral-900"
                      }`}
                    >
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={adjusting}
                      onClick={() => onAdjustStock?.(p, qty + 1)}
                      className="grid h-7 w-7 place-items-center text-neutral-500 transition hover:bg-neutral-50 disabled:opacity-40"
                      aria-label={`Increase stock for ${p.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-0.5">
                {!salonMode && hasProductBarcode && (
                  <button
                    type="button"
                    onClick={() => onPrint?.(p)}
                    className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                    aria-label={`Print label for ${p.name}`}
                    title="Print label"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onCopy?.(p)}
                  className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                  aria-label={`Copy ${p.name}`}
                  title="Copy"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(p)}
                  className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                  aria-label={`Edit ${p.name}`}
                  title="Edit"
                >
                  <Edit className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(p)}
                  className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Delete ${p.name}`}
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
