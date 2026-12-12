"use client";

import { Button } from "@/components/ui/button";
import { ShoppingBag, ChevronRight } from "lucide-react";
import { inr } from "./classic-helpers";

/* Order summary beside the catalogue on wide screens. */
export default function CartSummary({
  items,
  cartItemCount,
  cartSubtotal,
  cartUnitPrice,
  onCheckout,
  primaryColor,
  readablePrimary,
}) {
  return (
    <aside className="hidden xl:block">
      <div className="sticky top-6 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Your selection
            </p>
            <h2 className="mt-1 text-base font-extrabold text-slate-900">
              Order summary
            </h2>
          </div>
          <span
            className="grid h-9 min-w-9 place-items-center rounded-full px-2 text-xs font-extrabold"
            style={{
              backgroundColor: `${primaryColor}18`,
              color: primaryColor,
            }}
          >
            {cartItemCount}
          </span>
        </div>

        {cartItemCount > 0 ? (
          <>
            <div className="mt-4 max-h-[45vh] space-y-3 overflow-y-auto">
              {(items || []).map((item, index) => (
                <div
                  key={
                    item.lineId || `${item.productId || item.name}-${index}`
                  }
                  className="flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs font-bold text-slate-800">
                      {item.name || item.productName || "Item"}
                    </p>
                    {item.variantLabel && (
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {item.variantLabel}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-slate-500">
                      {Number(item.qty) || 0} × {inr(cartUnitPrice(item))}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-slate-900">
                    {inr(cartUnitPrice(item) * (Number(item.qty) || 0))}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  Estimated subtotal
                </span>
                <span className="text-lg font-black text-slate-900">
                  {inr(cartSubtotal)}
                </span>
              </div>
              {typeof onCheckout === "function" && (
                <Button
                  type="button"
                  onClick={onCheckout}
                  className="mt-4 h-11 w-full rounded-xl font-bold"
                  style={{
                    backgroundColor: primaryColor,
                    color: readablePrimary,
                  }}
                >
                  Continue <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              )}
              <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">
                Delivery charges and final total are calculated at checkout.
              </p>
            </div>
          </>
        ) : (
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center">
            <ShoppingBag className="mx-auto h-7 w-7 text-slate-300" />
            <p className="mt-2 text-xs font-bold text-slate-700">
              Your cart is empty
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              Add something you love to get started.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
