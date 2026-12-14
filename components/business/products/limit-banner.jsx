"use client";

import { Crown, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LimitBanner({ labels, items, productLimit, router, catalogUpgradeHref }) {
  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/5 via-white to-primary/5">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Crown className="h-5 w-5 text-primary" />
          </div>

          <div>
            <p className="font-semibold text-orange-950">
              {labels.items} limit reached
            </p>

            <p className="mt-1 text-sm text-orange-800">
              You have reached the{" "}
              <strong>
                {items.length}/{productLimit}
              </strong>{" "}
              {labels.items.toLowerCase()} included in your current plan.
            </p>

            <p className="mt-1 text-xs text-primary">
              Enable a catalog feature to add more{" "}
              {labels.items.toLowerCase()} and images.
            </p>
          </div>
        </div>

        <Button
          onClick={() => router.push(catalogUpgradeHref)}
          className="shrink-0 bg-primary text-white hover:bg-orange-700"
        >
          Browse catalog features
          <ArrowUpRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
