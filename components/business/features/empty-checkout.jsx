"use client";

import { ShoppingBag, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function EmptyCheckout({ closeCheckout }) {
  return (
    <Card className="mx-auto w-full max-w-xl overflow-hidden border-slate-200 shadow-lg">
      <div className="bg-gradient-to-br from-primary/10 via-white to-amber-50 px-6 py-8 text-center sm:px-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-primary shadow-sm ring-1 ring-primary/10">
          <ShoppingBag className="h-8 w-8" />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Feature checkout
        </p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">
          Your checkout is empty
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
          Your selection is empty or no longer available. Browse
          the feature list and choose the tools your business needs.
        </p>
        <Button
          type="button"
          className="mt-6"
          onClick={closeCheckout}
        >
          Browse features
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}
