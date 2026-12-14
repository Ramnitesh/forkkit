"use client";

import { toast } from "sonner";
import { Package, Barcode, Minus, Plus, Printer, Copy, Edit, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { skuFor, inr } from "./product-codes";

/* The pieces of one product, shared by the table and the phone card. */

export function stockOf(product, stockMode) {
  const tracked = stockMode && product.stockQty !== null && product.stockQty !== undefined;
  const qty = tracked ? Math.max(0, Number(product.stockQty) || 0) : 0;
  return { tracked, qty, out: tracked && qty <= 0, low: tracked && qty > 0 && qty <= 3 };
}

const stockTone = ({ out, low }) => (out ? "text-danger" : low ? "text-warning-foreground" : "text-foreground");

/* A button or link inside a row must not also open the row. */
const keepClick = (event) => event.stopPropagation();

async function copyBarcode(code) {
  try {
    await navigator.clipboard.writeText(code);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Failed to copy");
  }
}

export function ProductIdentity({ product, cats, salonMode, stockMode, hasProductBarcode, children }) {
  const { out } = stockOf(product, stockMode);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-border">
        {product.images?.[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.images[0]}
            alt={product.name || (salonMode ? "Service" : "Product")}
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
            className={cn("h-full w-full object-cover", out && "opacity-40 grayscale")}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-muted-foreground/50">
            <Package className="h-4 w-4" />
          </div>
        )}
        {out && (
          <span className="absolute inset-x-0 bottom-0 bg-black/60 py-px text-center text-[7px] font-bold uppercase leading-tight text-white">
            Out
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1">
          {(product.veg === true || product.veg === false) && (
            <span
              className={cn(
                "grid h-3.5 w-3.5 shrink-0 place-items-center rounded-sm border",
                product.veg ? "border-emerald-600" : "border-rose-600",
              )}
              title={product.veg ? "Vegetarian" : "Non-Vegetarian"}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", product.veg ? "bg-emerald-600" : "bg-rose-600")} />
            </span>
          )}
          <p className="truncate text-[13px] font-semibold leading-5 text-foreground" title={product.name}>
            {product.name}
          </p>
        </div>

        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-4 text-muted-foreground">
          <span className="font-mono text-[10px]">{skuFor(product, cats)}</span>
          {product.available === false && <span className="font-medium text-danger">• Unavailable</span>}
          {product.variants?.length > 0 && <span>• {product.variants.length} var</span>}
          {product.addons?.length > 0 && <span>• {product.addons.length} add-on</span>}
          {children}
        </div>

        {hasProductBarcode && product.barcode ? (
          <button
            type="button"
            onClick={(event) => {
              keepClick(event);
              copyBarcode(product.barcode);
            }}
            className="mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground"
            title="Copy barcode"
          >
            <Barcode className="h-3 w-3 shrink-0" />
            <span className="max-w-[140px] truncate sm:max-w-[220px]">{product.barcode}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ProductPrice({ product }) {
  return (
    <div className="whitespace-nowrap">
      <div className="text-[13px] font-bold text-foreground">{inr(product.discountPrice || product.price)}</div>
      {product.discountPrice ? (
        <div className="text-[10px] text-muted-foreground line-through">{inr(product.price)}</div>
      ) : null}
    </div>
  );
}

export function ProductStock({ product, stockMode, onAdjust, adjusting, compact = false }) {
  const stock = stockOf(product, stockMode);
  if (!stock.tracked) return <span className="text-xs text-muted-foreground">—</span>;

  const step = cn(
    "grid place-items-center text-muted-foreground transition hover:bg-muted disabled:opacity-40",
    compact ? "h-6 w-6" : "h-7 w-7",
  );
  return (
    <div className="inline-flex items-center rounded-md border border-border bg-card" onClick={keepClick}>
      <button
        type="button"
        disabled={adjusting}
        onClick={() => onAdjust(product, Math.max(0, stock.qty - 1))}
        className={step}
        aria-label={`Decrease stock for ${product.name}`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className={cn("min-w-[1.5rem] px-0.5 text-center text-xs font-semibold", stockTone(stock))}>
        {stock.qty}
      </span>
      <button
        type="button"
        disabled={adjusting}
        onClick={() => onAdjust(product, stock.qty + 1)}
        className={step}
        aria-label={`Increase stock for ${product.name}`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ProductActions({ product, showPrint, onPrint, onCopy, onEdit, onDelete, compact = false }) {
  const actions = [
    showPrint && { key: "print", Icon: Printer, label: `Print label for ${product.name}`, title: "Print label", run: onPrint },
    { key: "copy", Icon: Copy, label: `Copy ${product.name}`, title: "Copy", run: onCopy },
    { key: "edit", Icon: Edit, label: `Edit ${product.name}`, title: "Edit", run: onEdit },
    { key: "delete", Icon: Trash2, label: `Delete ${product.name}`, title: "Delete", run: onDelete },
  ].filter(Boolean);

  return (
    <div className={cn("inline-flex items-center", compact ? "gap-1" : "gap-0.5")} onClick={keepClick}>
      {actions.map(({ key, Icon, label, title, run }) => (
        <button
          key={key}
          type="button"
          onClick={() => run(product)}
          className={cn(
            "grid place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground",
            compact ? "h-6 w-6 border border-border bg-card" : "h-8 w-8",
            key === "delete" && "hover:bg-rose-50 hover:text-rose-600",
          )}
          aria-label={label}
          title={title}
        >
          <Icon className={compact ? "h-3 w-3" : "h-4 w-4"} />
        </button>
      ))}
    </div>
  );
}
