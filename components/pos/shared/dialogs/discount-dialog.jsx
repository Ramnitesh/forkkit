"use client";

import { useEffect, useMemo, useState } from "react";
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
import { inr } from "@/components/pos/shared/pos-utils";
import { useDiscardGuard } from "./use-discard-guard";
import { ConfirmDialog } from "./confirm-dialog";

export function DiscountDialog({
  open,
  onOpenChange,
  maximum = 0,
  current = 0,
  onApply,
}) {
  const [mode, setMode] = useState("percent");
  const [value, setValue] = useState("");

  const dirty = Boolean(String(value).trim());
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (open) {
      setMode("percent");
      setValue("");
    }
  }, [open]);

  const amount = useMemo(() => {
    const number = Number(value);

    if (!Number.isFinite(number) || number <= 0) return 0;

    return mode === "percent"
      ? Math.min(maximum, Math.round(((maximum * number) / 100) * 100) / 100)
      : Math.min(maximum, Math.round(number * 100) / 100);
  }, [mode, value, maximum]);

  const apply = () => {
    onApply(amount);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      {/* Above the collect-payment screen (z-100), which stays open behind it. */}
      <DialogContent className="z-[120] max-w-sm" overlayClassName="z-[120]">
        <DialogHeader>
          <DialogTitle>Order discount</DialogTitle>
          <DialogDescription>
            Applies after membership discount. Maximum {inr(maximum)} on this
            bill.
          </DialogDescription>
        </DialogHeader>

        <div className="flex rounded-xl border border-border p-1">
          <button
            type="button"
            onClick={() => setMode("percent")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${mode === "percent" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            Percentage
          </button>
          <button
            type="button"
            onClick={() => setMode("flat")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${mode === "flat" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            Flat amount
          </button>
        </div>

        <Input
          autoFocus
          type="number"
          min="0"
          step="0.01"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={mode === "percent" ? "Discount %" : "Discount amount"}
        />

        <div className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">Discount</span>
          <span className="font-bold text-success">-{inr(amount)}</span>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onApply(0);
              onOpenChange(false);
            }}
          >
            Remove
          </Button>
          <Button type="button" onClick={apply}>
            Apply discount
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this discount?"
          description="The discount you entered will not be applied to this bill."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}
