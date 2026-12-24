"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Minus, Package, Plus, StickyNote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import OrderItemOptions from "@/components/business/orders/OrderItemOptions";
import { inr } from "@/components/pos/shared/pos-utils";
import { LineStaffPicker } from "./line-staff-picker";

/* One line of the bill, with its quantity, note and remove controls. */
export default function CartLine({
  item,
  messageLabel = "Message",
  onQtyChange,
  onAddLine,
  onRemove,
  staffList = null,
  staffNames = null,
  defaultStaffId = "",
  onNotes,
  onSaveNotes,
  onPreview,
  disabled = false,
  payment = null,
}) {
  const editingNotes = item._editingNotes || false;
  const [savingNotes, setSavingNotes] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const paidStatus = payment?.status || null;
  const partialTitle =
    paidStatus === "partial"
      ? `${inr(payment.paid)} of ${inr(payment.due)} paid`
      : undefined;
  const imageUrl =
    typeof item.image === "string"
      ? item.image
      : item.image?.url || item.image?.src || item.image?.imageUrl || "";
  const showImage = Boolean(imageUrl) && !imgFailed;
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState("");
  /* Rooms, tables and chairs are priced by their booking, and paid lines are locked. */
  const canEditPrice = !disabled && !item._resource && paidStatus !== "paid";

  const commitPrice = () => {
    const next = Math.max(0, Number(priceDraft));

    setEditingPrice(false);

    if (!Number.isFinite(next) || priceDraft === "" || next === Number(item.unitPrice || 0)) return;

    onNotes(item.lineId, { unitPrice: next, price: next, priceOverridden: true });
  };

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const saveNotes = async () => {
    if (savingNotes) return;

    setSavingNotes(true);

    try {
      const saved = await onSaveNotes?.(item.lineId);

      // Keep the editor open when the parent reports a failed save.
      if (saved !== false) {
        onNotes(item.lineId, { _editingNotes: false });
      }
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="relative rounded-xl border border-border bg-card p-2 pl-3 shadow-none">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onRemove(item.lineId)}
          className="absolute left-0 top-1/2 z-10 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition hover:border-danger/40 hover:bg-danger-surface hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Remove item"
          title="Remove item"
        >
          <X className="h-2.5 w-2.5" />
        </button>
        <button
          type="button"
          onClick={() => onPreview?.(item)}
          className="shrink-0 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
          aria-label={`View ${item.name || "item"} details`}
          title="View item details"
        >
          {showImage ? (
            <img
              src={imageUrl}
              alt={item.name || "Product"}
              className="h-11 w-11 rounded-lg border border-border/60 bg-muted object-cover transition hover:opacity-90"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border/60 bg-muted text-muted-foreground/40 transition hover:bg-muted/80">
              <Package className="h-4 w-4" />
            </div>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onPreview?.(item)}
                className="line-clamp-1 text-left text-[11px] font-semibold leading-tight text-foreground hover:underline"
                title="View item details"
              >
                {item.name}
              </button>
              {paidStatus === "paid" ? (
                <span className="shrink-0 rounded-full bg-success-surface px-1.5 py-0.5 text-[8px] font-bold uppercase leading-none text-success">
                  Paid
                </span>
              ) : paidStatus === "partial" ? (
                <span
                  className="shrink-0 rounded-full bg-warning-surface px-1.5 py-0.5 text-[8px] font-bold uppercase leading-none text-warning-foreground"
                  title={partialTitle}
                >
                  Partial
                </span>
              ) : paidStatus === "unpaid" ? (
                <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[8px] font-bold uppercase leading-none text-muted-foreground">
                  Unpaid
                </span>
              ) : null}
            </div>
          </div>
          {editingPrice ? (
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              autoFocus
              value={priceDraft}
              onChange={(event) => setPriceDraft(event.target.value)}
              onBlur={commitPrice}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") setEditingPrice(false);
              }}
              aria-label={`Price of ${item.name || "item"}`}
              className="mt-0.5 h-6 w-24 px-1.5 text-[11px]"
            />
          ) : canEditPrice ? (
            <button
              type="button"
              onClick={() => {
                setPriceDraft(String(Number(item.unitPrice || 0)));
                setEditingPrice(true);
              }}
              className="mt-0.5 block text-left text-[9px] text-muted-foreground/60 underline decoration-dotted underline-offset-2 hover:text-foreground"
              title="Change the price of this item"
            >
              {inr(item.unitPrice)} each{item.priceOverridden ? " (edited)" : ""}
            </button>
          ) : (
            <p className="mt-0.5 text-[9px] text-muted-foreground/60">
              {inr(item.unitPrice)} each
            </p>
          )}
          <OrderItemOptions
            item={item}
            messageLabel={messageLabel}
            includePrices
            includeNotes={false}
            inline
            className="mt-0.5 w-full min-w-0"
          />
          {item.notes && !editingNotes && (
            <button
              type="button"
              onClick={() => onNotes(item.lineId, { _editingNotes: true })}
              className="mt-0.5 block w-full min-w-0 whitespace-normal break-words text-left text-[9px] italic leading-tight text-primary"
              title="Edit item note"
            >
              {item.notes}
            </button>
          )}
        </div>

        {/* Amount on top; the controls sit under it, all round and one height. */}
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-[13px] font-extrabold tabular-nums leading-none text-foreground">
            {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
          </span>

          <div className="flex items-center gap-1.5">
            {!item._resource && (staffList || item.staffId || defaultStaffId) && (
              <LineStaffPicker
                staffId={item.staffId}
                defaultStaffId={defaultStaffId}
                staff={staffList || staffNames || []}
                readOnly={!staffList}
                disabled={disabled}
                onChange={(staffId) => onNotes(item.lineId, { staffId })}
              />
            )}

            {onAddLine && !item._resource && (
              <button
                type="button"
                onClick={() => onAddLine(item.lineId)}
                disabled={disabled}
                className="flex h-6 shrink-0 items-center gap-0.5 rounded-full border border-border bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground transition hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Add as a new line"
                title="Add as a new line"
              >
                <Plus className="h-3 w-3" />
                Line
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onNotes(item.lineId, { _editingNotes: !editingNotes })
              }
              disabled={savingNotes || disabled}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                item.notes
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-border bg-muted text-muted-foreground hover:text-primary"
              }`}
              aria-label={item.notes ? "Edit note" : "Add note"}
              title={item.notes ? "Edit note" : "Add note"}
            >
              <StickyNote className="h-3 w-3" />
            </button>

            <div className="flex h-6 items-center rounded-full border border-border bg-muted/60">
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onQtyChange(item.lineId, Math.max(0, Number(item.qty) - 1))
                }
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="min-w-4 text-center text-[11px] font-bold tabular-nums text-foreground">
                {item.qty}
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onQtyChange(item.lineId, Number(item.qty) + 1)}
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Increase quantity"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {editingNotes && (
        <div className="mt-1.5 flex gap-1">
          <Input
            autoFocus
            value={item.notes || ""}
            onChange={(event) =>
              onNotes(item.lineId, { notes: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveNotes();
              }

              if (event.key === "Escape" && !savingNotes) {
                onNotes(item.lineId, { _editingNotes: false });
              }
            }}
            placeholder="Item note (e.g. no onion)"
            className="h-7 min-h-0 rounded-lg py-0 text-[10px]"
            disabled={savingNotes}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 min-w-[48px] gap-0.5 px-2 text-[9px]"
            onClick={saveNotes}
            disabled={savingNotes}
          >
            {savingNotes ? (
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-border border-t-foreground" />
                Saving
              </span>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" />
                Done
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
