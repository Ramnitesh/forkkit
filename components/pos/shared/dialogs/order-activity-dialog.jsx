"use client";

import { useEffect, useState } from "react";
import { History, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { inr } from "@/components/pos/shared/pos-utils";
import { formatDateTime } from "@/lib/utils";
import { loadOrderEvents } from "@/lib/pos/api";
import { useTenantStore } from "@/lib/business/tenant-store";
import { recordCreatedLabel } from "@/lib/orders/record-labels";

/* Older "Record created (pickup)" rows read as the record's own kind: an appointment for a service business. */
function eventSummary(event, template) {
  const legacy = /^Record created \((.+)\)/.exec(event.summary || "");

  if (!legacy) return event.summary || "Order updated";

  return event.summary.replace(legacy[0], recordCreatedLabel(template, legacy[1]));
}

export function OrderActivityDialog({ open, onOpenChange, orderId }) {
  const template = useTenantStore((state) => state.tenant?.template);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !orderId) {
      setEvents([]);
      setError("");
      setLoading(false);
      return;
    }

    let active = true;

    setLoading(true);
    setError("");

    loadOrderEvents(orderId)
      .then((list) => {
        if (active) setEvents(list);
      })
      .catch((err) => {
        if (active) {
          setEvents([]);
          setError(err.message || "Could not load activity");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, orderId]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 border-b px-4 py-3 text-left">
          <SheetTitle className="flex items-center gap-2">
            <History className="h-4 w-4" />
            Order activity
          </SheetTitle>
          <SheetDescription>
            Every recorded change on this order, newest first.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading activity…
          </div>
        ) : error ? (
          <p className="m-4 rounded-lg border border-danger/20 bg-danger-surface px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <History className="h-8 w-8 text-muted-foreground/40" />
            <p className="mt-2 text-xs text-muted-foreground">
              No activity recorded for this order yet.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <ol className="relative ml-2 space-y-3 border-l border-border pl-4">
              {events.map((event) => {
                const walletRefunded = Number(
                  event.detail?.generalWalletRefunded || 0,
                );
                const membershipReturned = Number(
                  event.detail?.membershipCreditReturned || 0,
                );

                return (
                  <li key={event.id} className="relative">
                    <span
                      className={[
                        "absolute -left-[22px] top-1 h-2 w-2 rounded-full ring-4 ring-white",
                        event.eventType === "created"
                          ? "bg-primary"
                          : event.eventType === "status_changed"
                            ? "bg-success"
                            : event.eventType === "payment_changed"
                              ? "bg-warning"
                              : event.eventType === "record_reset"
                                ? "bg-danger"
                                : "bg-muted-foreground",
                      ].join(" ")}
                    />

                    <p className="text-xs font-medium text-foreground">
                      {eventSummary(event, template)}
                    </p>

                    {event.eventType === "record_reset" &&
                      (walletRefunded > 0 || membershipReturned > 0) && (
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {walletRefunded > 0 && (
                            <>{inr(walletRefunded)} to the wallet</>
                          )}
                          {walletRefunded > 0 && membershipReturned > 0 && (
                            <> · </>
                          )}
                          {membershipReturned > 0 && (
                            <>{inr(membershipReturned)} of membership credit</>
                          )}
                        </p>
                      )}

                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {event.changedByName || "System"}
                      {event.createdAt
                        ? ` · ${formatDateTime(event.createdAt)}`
                        : ""}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
