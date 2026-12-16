"use client";

import { X } from "lucide-react";

/* Free resources held by a booking: linked to it, but nothing to bill. */
export default function AttachedResources({ resources, onRemove, disabled }) {
  if (!resources.length) return null;

  return (
    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-semibold text-muted-foreground">Booked</span>
      {resources.map((item) => (
        <span
          key={item.lineId}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted py-1 pl-2.5 pr-1 text-[11px] font-medium text-foreground"
        >
          {item.name}
          {Number(item.qty || 1) > 1 ? ` × ${item.qty}` : ""}
          <button
            type="button"
            onClick={() => onRemove(item.lineId)}
            disabled={disabled}
            aria-label={`Remove ${item.name}`}
            className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-50"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
