"use client";

import { Button } from "@/components/ui/button";
import { Minus, Plus } from "lucide-react";
import { formatInr } from "../shared/ui";
import { ProductLabelMarker } from "@/components/slug/common/product-label";

/* One dish in the full food menu. */
export default function MenuCard({
  product,
  tenant,
  qty = 0,
  onAdd,
  onIncrement,
  onDecrement,
  onOpen,
}) {
  const price = product.discountPrice || product.price;

  const tracked = product.stockQty !== null && product.stockQty !== undefined;

  const soldOut = tracked && Number(product.stockQty) <= 0;

  return (
    <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-2.5">
      <button
        type="button"
        onClick={() => onOpen(product)}
        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 p-1"
        aria-label={`View ${product.name}`}
      >
        {product.images?.[0] ? (
          <img
            src={product.images[0]}
            alt={product.name}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-2xl">
            🍽️
          </span>
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="text-left"
        >
          <p className="line-clamp-1 text-sm font-bold text-slate-900">
            {product.name}
          </p>

          {product.description && (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-slate-500">
              {product.description}
            </p>
          )}
        </button>

        <ProductLabelMarker
          t={tenant}
          value={product.diet}
          className="mt-1 w-fit"
        />

        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="text-sm font-black text-slate-900">
            {formatInr(price)}
          </span>

          {soldOut ? (
            <span className="text-[10px] font-bold uppercase text-rose-500">
              Out of stock
            </span>
          ) : qty > 0 ? (
            <div className="flex items-center rounded-full border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => onDecrement(product)}
                aria-label={`Remove one ${product.name}`}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
              >
                <Minus className="h-4 w-4" />
              </button>

              <span className="min-w-[1.25rem] text-center text-sm font-bold text-slate-900">
                {qty}
              </span>

              <button
                type="button"
                onClick={() => onIncrement(product)}
                aria-label={`Add one ${product.name}`}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-[10px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => onAdd(product)}
            >
              ADD
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
