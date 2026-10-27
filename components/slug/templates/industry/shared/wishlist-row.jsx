"use client";

import { Button } from "@/components/ui/button";
import { Minus, Plus } from "lucide-react";

import { formatInr } from "./ui";
import { ProductLabelMarker } from "@/components/slug/common/product-label";

/**
 * One saved product, with the same stepper the cards use plus a quiet
 * remove. "Remove" only drops it from the wishlist - the cart line, if any,
 * is untouched, so a shopper can trim their wishlist without accidentally
 * emptying the bag.
 */
export function WishlistRow({
  product,
  t,
  qty,
  onOpen,
  onAdd,
  onIncrement,
  onDecrement,
  onRemove,
}) {
  const price = Number(product?.discountPrice ?? product?.price ?? 0);

  return (
    <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <button
        type="button"
        onClick={() => onOpen(product)}
        aria-label={`View ${product.name}`}
        className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100"
      >
        {product.images && product.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.images[0]}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-2xl">
            🛍️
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
        </button>

        <ProductLabelMarker
          t={t}
          value={product.diet}
          className="mt-1 w-fit"
        />

        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-sm font-black text-slate-900">
            {formatInr(price)}
          </span>

          {product.discountPrice ? (
            <span className="text-xs text-slate-400 line-through">
              {formatInr(product.price)}
            </span>
          ) : null}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          {qty > 0 ? (
            <div className="flex items-center rounded-full border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => onDecrement(product)}
                aria-label={`Remove one ${product.name}`}
                className="grid h-7 w-7 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <span className="min-w-[1.25rem] text-center text-xs font-bold text-slate-900">
                {qty}
              </span>

              <button
                type="button"
                onClick={() => onIncrement(product)}
                aria-label={`Add one ${product.name}`}
                className="grid h-7 w-7 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-[11px] font-bold"
              style={{
                backgroundColor: t?.primaryColor || "#0f172a",
                color: "#fff",
              }}
              onClick={() => onAdd(product)}
            >
              Add to cart
            </Button>
          )}

          <button
            type="button"
            onClick={() => onRemove(product.id)}
            className="text-xs font-semibold text-rose-500 transition hover:text-rose-600"
          >
            Remove
          </button>
        </div>
      </div>
    </div>
  );
}
