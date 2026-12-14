"use client";

import { Clock3, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inr } from "./feature-utils";

export function SelectionBar({
  selected,
  coupon,
  total,
  payable,
  pendingRequest,
  openAwaitingFeatures,
  openCheckout,
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-white/10 bg-slate-950/95 px-4 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] pt-3 text-white shadow-[0_-8px_30px_rgba(15,23,42,0.25)] backdrop-blur sm:bottom-4 sm:left-auto sm:right-6 sm:w-[min(100%_-_3rem,28rem)] sm:rounded-2xl sm:border sm:border-slate-800 sm:px-4 sm:py-3 sm:pb-3">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">
            {selected.length} feature{selected.length === 1 ? "" : "s"}{" "}
            selected
          </p>
          <p className="text-xs text-white/60">
            {coupon ? (
              <>
                <span className="mr-1 line-through">{inr(total)}</span>
                Total:{" "}
                <span className="font-bold text-white">{inr(payable)}</span>
              </>
            ) : (
              <>
                Total:{" "}
                <span className="font-bold text-white">{inr(total)}</span>
              </>
            )}{" "}
            · yearly
          </p>
        </div>
        {pendingRequest && selected.length === 0 ? (
          <Button
            type="button"
            variant="outline"
            className="shrink-0 rounded-xl font-bold"
            onClick={openAwaitingFeatures}
          >
            <Clock3 className="mr-1.5 h-4 w-4" />
            View awaiting features
          </Button>
        ) : (
          <Button
            className="shrink-0 rounded-xl font-bold shadow-sm"
            onClick={openCheckout}
          >
            Go to checkout
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
