"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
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
import { useDiscardGuard } from "./use-discard-guard";
import { ConfirmDialog } from "./confirm-dialog";

export function CustomItemDialog({ open, onOpenChange, onAdd }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");
  const [notes, setNotes] = useState("");

  const dirty = Boolean(
    name.trim() || price.trim() || String(qty).trim() !== "1" || notes.trim(),
  );
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (!open) {
      setName("");
      setPrice("");
      setQty("1");
      setNotes("");
    }
  }, [open]);

  const submit = () => {
    const amount = Number(price);

    if (!name.trim() || !Number.isFinite(amount) || amount < 0) {
      toast.error("Enter an item name and a valid price");
      return;
    }

    onAdd({
      productId: `custom-${Date.now()}`,
      name: name.trim(),
      unitPrice: amount,
      qty: Math.max(1, Math.floor(Number(qty) || 1)),
      notes: notes.trim(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Custom item</DialogTitle>
          <DialogDescription>
            Add something that is not in the catalog.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Item name"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="Price"
            />
            <Input
              type="number"
              min="1"
              step="1"
              value={qty}
              onChange={(event) => setQty(event.target.value)}
              placeholder="Qty"
            />
          </div>
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Note (optional)"
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={requestClose}>
            Cancel
          </Button>
          <Button type="button" onClick={submit}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add item
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this item?"
          description="The item details you entered will not be added to the bill."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}
