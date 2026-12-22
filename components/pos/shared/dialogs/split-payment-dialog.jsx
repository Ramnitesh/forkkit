"use client";

import { useEffect, useState } from "react";
import { Plus, Split, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inr, paymentLabel } from "@/components/pos/shared/pos-utils";
import { useDiscardGuard } from "./use-discard-guard";
import { ConfirmDialog } from "./confirm-dialog";

export function SplitPaymentDialog({
  open,
  onOpenChange,
  total,
  initial = [],
  onSave,
  allowOutstanding = false,
}) {
  const [rows, setRows] = useState([]);
  const [baseline, setBaseline] = useState("");

  useEffect(() => {
    if (!open) return;

    const startingRows = initial.length
      ? initial.map((row) => ({ ...row, amount: String(row.amount) }))
      : [
          {
            method: "cash",
            amount: String(total),
          },
        ];

    setRows(startingRows);
    setBaseline(JSON.stringify(startingRows));
  }, [open, initial, total]);

  const dirty = JSON.stringify(rows) !== baseline;
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  const allocated = rows.reduce(
    (sum, row) => sum + (Number(row.amount) || 0),
    0,
  );
  const remaining = Math.round((total - allocated) * 100) / 100;

  const updateRow = (index, patch) => {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  };

  const save = () => {
    const cleaned = rows
      .map((row) => ({
        method: row.method,
        amount: Math.round((Number(row.amount) || 0) * 100) / 100,
      }))
      .filter((row) => row.amount > 0);

    if (!cleaned.length) {
      toast.error("Add at least one payment");
      return;
    }

    if (Math.abs(remaining) > 0.01) {
      toast.error(
        remaining > 0
          ? `Allocate another ${inr(remaining)}`
          : `Remove ${inr(Math.abs(remaining))}`,
      );
      return;
    }

    onSave(cleaned);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Split payment</DialogTitle>
          <DialogDescription>
            Split {inr(total)} across multiple methods.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <select
                value={row.method}
                onChange={(event) =>
                  updateRow(index, { method: event.target.value })
                }
                className="h-9 w-28 rounded-lg border border-border bg-card px-2 text-xs"
              >
                {["cash", "upi", "card", ...(allowOutstanding ? ["outstanding"] : [])].map((method) => (
                  <option key={method} value={method}>
                    {paymentLabel(method)}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={row.amount}
                onChange={(event) =>
                  updateRow(index, { amount: event.target.value })
                }
                className="h-9 flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() =>
                  setRows((current) =>
                    current.filter((_, rowIndex) => rowIndex !== index),
                  )
                }
                aria-label="Remove payment row"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setRows((current) => [
              ...current,
              { method: "upi", amount: String(Math.max(0, remaining)) },
            ])
          }
          className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border py-2 text-[11px] font-semibold text-muted-foreground hover:border-primary/20 hover:text-primary"
        >
          <Plus className="h-3.5 w-3.5" />
          Add payment
        </button>

        <div className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            {remaining >= 0 ? "Remaining" : "Over"}
          </span>
          <span
            className={
              Math.abs(remaining) < 0.01
                ? "font-bold text-success"
                : "font-bold text-primary"
            }
          >
            {inr(Math.abs(remaining))}
          </span>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={requestClose}>
            Cancel
          </Button>
          <Button type="button" onClick={save}>
            <Split className="mr-1.5 h-4 w-4" />
            Use split
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this split?"
          description="The payment rows you entered will not be used."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}
