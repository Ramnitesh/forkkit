"use client";

import { CalendarClock, BadgeIndianRupee, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, inr } from "./feature-utils";
import { CONFIGURABLE } from "./catalog";

export function ManagePanel({
  feature,
  isFree,
  left,
  configKey,
  closeConfig,
  manageKey,
  closeManage,
  openConfig,
  isSelected,
  toggleSelect,
  busyKey,
  deactivate,
}) {
  return (
    <div className="mt-3 space-y-1.5 rounded-xl border bg-white p-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" />
          Started
        </span>
        <span className="font-semibold">
          {formatDate(feature.activation?.startedAt)}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" />
          {isFree ? "Validity" : "Renews / expires"}
        </span>
        <span className="font-semibold">
          {isFree ? (
            "Lifetime · never expires"
          ) : (
            <>
              {formatDate(
                feature.activation?.expiresAt,
              )}
              {left !== null && left >= 0 ? (
                <span className="ml-1 font-normal text-muted-foreground">
                  ({left}d)
                </span>
              ) : null}
            </>
          )}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <BadgeIndianRupee className="h-3.5 w-3.5" />
          Last payment
        </span>
        <span className="font-semibold">
          {feature.activation
            ? inr(feature.activation.amount)
            : inr(feature.yearlyPrice)}
        </span>
      </div>

      {feature.activation?.paymentRef && (
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">
            Reference
          </span>
          <span className="max-w-[140px] truncate font-mono text-[10px]">
            {feature.activation?.paymentRef}
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1.5">
        {CONFIGURABLE[feature.key] && (
          <Button
            size="sm"
            variant="outline"
            className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={() => {
              if (configKey === feature.key) {
                closeConfig();
                return;
              }

              if (manageKey) {
                closeManage();
                return;
              }

              openConfig(feature.key);
            }}
          >
            {configKey === feature.key
              ? "Hide settings"
              : `Manage ${CONFIGURABLE[feature.key].label.toLowerCase()}`}
          </Button>
        )}

        {!isFree && (
          <Button
            size="sm"
            variant="outline"
            className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            disabled={isSelected}
            onClick={() => {
              toggleSelect(feature.key);
              if (manageKey) closeManage();
            }}
          >
            {isSelected ? "In request" : "Renew 1 year"}
          </Button>
        )}

        {feature.key !== "customerLogin" && (
          <Button
            size="sm"
            variant="ghost"
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            disabled={busyKey === feature.key}
            onClick={() => deactivate(feature)}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            Turn off
          </Button>
        )}

        <Button
          size="sm"
          variant="ghost"
          onClick={closeManage}
        >
          Close
        </Button>
      </div>
    </div>
  );
}
