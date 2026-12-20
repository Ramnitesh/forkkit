"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { History, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inr, isBookingMode, recordKindLabel, recordTypeLabel } from "@/components/pos/shared/pos-utils";
import { getOrderStatusLabel } from "@/lib/orders/order-status";
import { getStatusLabel, kindForMode } from "@/lib/orders/order-status-config";

export function HeldOrdersDialog({
  open,
  onOpenChange,
  orders,
  statusConfig,
  onRecall,
  onDiscard,
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const stageLabel = useCallback(
    (order) =>
      order?.isLocal
        ? "Draft"
        : getStatusLabel(
        statusConfig,
        kindForMode(order?.mode),
        order?.status,
      ) ||
      getOrderStatusLabel(order?.status) ||
      "Pending",
    [statusConfig],
  );

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();

    if (!value) return orders;

    return orders.filter((order) => {
      const customer = order.customer || {};

      return [
        order.token,
        customer.name,
        customer.phone,
        recordKindLabel(order?.mode),
        recordTypeLabel(order?.mode),
        stageLabel(order),
      ].some((field) => String(field || "").toLowerCase().includes(value));
    });
  }, [orders, query, stageLabel]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Held items</DialogTitle>
          <DialogDescription>
            Recall an order, booking or appointment you put on hold. Unsaved
            drafts kept on this device appear here too.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search token, name, phone or type"
            className="h-9 pl-9"
          />
        </div>

        <div className="max-h-[60vh] space-y-1.5 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <History className="h-8 w-8 text-muted-foreground/40" />
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                No held items
              </p>
            </div>
          ) : (
            filtered.map((order) => {
              const customer = order.customer || {};
              const items = Array.isArray(order.items) ? order.items : [];
              const typeLabel = recordKindLabel(order?.mode);
              const stage = stageLabel(order);

              return (
                <div
                  key={order.id}
                  className="flex items-center gap-2 rounded-xl border border-border px-2.5 py-2"
                >
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 shrink-0 text-muted-foreground hover:text-danger"
                    onClick={() => onDiscard(order)}
                    aria-label="Remove held item"
                    title="Remove held item"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-[10px] font-bold text-primary">
                    {order.isLocal ? "Draft" : order.token || "—"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1 truncate text-[11px] font-semibold text-foreground">
                      <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                        {typeLabel}
                      </span>
                      <span className="truncate">{customer.name || "Walk-in"}</span>
                      <span className="shrink-0 font-normal text-muted-foreground">
                        · {items.length} items
                      </span>
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {stage}
                      </span>
                      {!isBookingMode(order?.mode) ? (
                        <span> · {recordTypeLabel(order?.mode)}</span>
                      ) : null}
                      <span>
                        {" · "}
                        {new Date(order.createdAt).toLocaleString("en-IN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-bold text-foreground">
                    {inr(order.total)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2.5 text-[10px]"
                    onClick={() => {
                      if (onRecall(order) !== false) onOpenChange(false);
                    }}
                  >
                    Recall
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
