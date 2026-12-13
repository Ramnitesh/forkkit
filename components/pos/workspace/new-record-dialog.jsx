"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function NewRecordDialog({
  newPosChoiceOpen,
  setNewPosChoiceOpen,
  bookingTypeLabel,
  startNewPos,
  saleMode,
  bookingMode,
}) {
  return (
    <Dialog open={newPosChoiceOpen} onOpenChange={setNewPosChoiceOpen}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>New Sale or {bookingTypeLabel}?</DialogTitle>
          <DialogDescription>
            Choose the type of POS record to open.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => startNewPos(saleMode)}
          >
            Open sale
          </Button>
          <Button type="button" onClick={() => startNewPos(bookingMode)}>
            Open {bookingTypeLabel.toLowerCase()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
