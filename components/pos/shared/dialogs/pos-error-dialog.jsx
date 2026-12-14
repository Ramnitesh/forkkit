"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function PosErrorDialog({ open, onOpenChange, message }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-surface text-danger">
          <CircleAlert className="h-6 w-6" />
        </div>
        <DialogTitle className="text-center">Could not complete</DialogTitle>
        <DialogDescription className="text-center">{message}</DialogDescription>
        <Button type="button" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}
