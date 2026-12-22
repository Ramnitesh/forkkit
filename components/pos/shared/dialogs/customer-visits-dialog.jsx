"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiJson } from "@/lib/pos/api";
import { inr } from "@/components/pos/shared/pos-utils";

const when = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "-";

function itemsText(items = []) {
  if (!items.length) return "";
  const shown = items
    .slice(0, 4)
    .map((item) => `${item.qty || 1}× ${item.name || "Item"}`)
    .join(", ");

  return items.length > 4 ? `${shown} +${items.length - 4} more` : shown;
}

/* A customer's past bills here, newest first. */
export function CustomerVisitsDialog({ open, onOpenChange, customer }) {
  const [visits, setVisits] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open || !customer?.id) return undefined;

    let active = true;
    setVisits(null);
    setFailed(false);

    apiJson(`/api/business/customers/${encodeURIComponent(customer.id)}/visits`)
      .then((data) => active && setVisits(data.visits || []))
      .catch(() => active && setFailed(true));

    return () => {
      active = false;
    };
  }, [open, customer?.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Visit history</DialogTitle>
          <DialogDescription>
            {customer?.name || customer?.phone || "This customer"}
            {visits ? ` · ${visits.length} visit${visits.length === 1 ? "" : "s"}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-1.5 overflow-y-auto">
          {failed ? (
            <p className="py-6 text-center text-xs text-danger">Could not load the visit history.</p>
          ) : visits === null ? (
            <div className="flex justify-center py-8 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : visits.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No visits yet.</p>
          ) : (
            visits.map((visit) => (
              <div
                key={visit.id}
                className="rounded-xl border border-border px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">
                    {when(visit.createdAt)}
                  </p>
                  <p className="text-xs font-bold tabular-nums text-foreground">
                    {inr(visit.total)}
                  </p>
                </div>
                <p className="mt-0.5 text-[11px] capitalize text-muted-foreground">
                  {visit.token ? `#${visit.token} · ` : ""}
                  {visit.mode || "order"}
                  {visit.paymentType ? ` · ${visit.paymentType}` : ""}
                </p>
                {itemsText(visit.items) && (
                  <p className="mt-1 text-[11px] text-muted-foreground">{itemsText(visit.items)}</p>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
