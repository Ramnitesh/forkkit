"use client";

import { Crown, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function CategoryLimitNotice({ labels, router, catalogUpgradeHref }) {
  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-primary/20 bg-primary/5">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Crown className="h-5 w-5 text-primary" />
          </div>

          <div>
            <p className="font-semibold text-foreground">
              {labels.limitTitle}
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              {labels.limitDescription}
            </p>

            <p className="mt-1 text-xs text-primary">
              {labels.limitUpgrade}
            </p>
          </div>
        </div>

        <Button
          onClick={() => router.push(catalogUpgradeHref)}
          variant="primary"
          className="shrink-0"
        >
          Browse catalog features
          <ArrowUpRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
