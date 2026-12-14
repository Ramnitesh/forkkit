"use client";

import { Settings2, Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackBusinessEvent } from "@/lib/core/client-track";

export function CardFooter({
  isActive,
  isFree,
  left,
  isPending,
  isSelected,
  renderActivationBadge,
  feature,
  openManage,
  toggleSelect,
}) {
  return (
    <div className="mt-auto">
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-3">
        <div className="min-w-0 flex-1 self-center">
          {isActive ? (
            <span className="block text-[11px] leading-4 text-muted-foreground">
              {isFree
                ? "Included at no cost"
                : left !== null && left >= 0
                  ? `Active · ${left} day${left === 1 ? "" : "s"} left`
                  : "Active"}
            </span>
          ) : isPending ? (
            <span className="block text-[11px] font-medium leading-4 text-neutral-700">
              Awaiting payment confirmation
            </span>
          ) : (
            <span className="block text-[11px] leading-4 text-muted-foreground">
              {isSelected
                ? "Added to your selection"
                : "Available to add"}
            </span>
          )}
          {renderActivationBadge()}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {isActive &&
          feature.key !== "customerLogin" ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-lg border border-input bg-secondary px-2.5 text-xs text-secondary-foreground hover:bg-secondary/80"
              onClick={() => {
                trackBusinessEvent(
                  "feature_manage_open",
                  "/business/features",
                  {
                    featureKey: feature.key,
                  },
                );
                openManage(feature.key);
              }}
            >
              <Settings2 className="mr-1 h-3.5 w-3.5" />
              Manage
            </Button>
          ) : !isActive && !isPending ? (
            <Button
              size="sm"
              variant={
                isSelected ? "outline" : "default"
              }
              className={`h-8 rounded-lg px-3 text-xs ${isSelected ? "" : "shadow-sm"}`}
              onClick={() => {
                if (!isSelected) {
                  trackBusinessEvent(
                    "feature_interest",
                    "/business/features",
                    {
                      featureKey: feature.key,
                    },
                  );
                }
                toggleSelect(feature.key);
              }}
            >
              {isSelected ? (
                <>
                  <Check className="mr-1 h-3.5 w-3.5" />
                  Added
                </>
              ) : feature.state === "expired" ||
                feature.state === "deactivated" ? (
                <>
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Re-activate
                </>
              ) : (
                <>
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add to business
                </>
              )}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
