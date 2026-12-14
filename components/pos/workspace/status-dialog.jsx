"use client";

import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import OrderStatusStepper from "@/components/business/orders/OrderStatusStepper";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { canonicalStatusKey } from "@/lib/orders/order-status-config";
import { cn } from "@/lib/utils";
import { STATUS_DOT_STYLES } from "@/components/business/orders/OrderStatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function StatusDialog({
  statusOpen,
  requestStatusClose,
  setStatusOpen,
  setStatusNote,
  draftRef,
  setPendingStatus,
  draft,
  pendingStatus,
  mode,
  statusKind,
  statusConfig,
  currentStatusValue,
  statusOptions,
  statusNote,
  statusDirty,
  statusNoteDirty,
  saveStatusDialog,
  statusSaving,
  saving,
}) {
  return (
    <Dialog
      open={statusOpen}
      onOpenChange={(open) => {
        if (!open) {
          requestStatusClose();
          return;
        }

        /*
         * The saved note lives on the record, so opening the editor seeds
         * the textarea with it - the current note is visible (and editable)
         * right where it was written, instead of hanging in mid-air.
         */
        setStatusOpen(true);
        setStatusNote(String(draftRef.current?.trackingNote || ""));
        setPendingStatus(String(draftRef.current?.status || ""));
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Update Order Status</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {draft?.status && (
            <div className="flex justify-center py-2">
              <OrderStatusStepper
                status={pendingStatus || draft.status}
                mode={draft.mode || mode}
                kind={statusKind}
                config={statusConfig}
                onStepClick={(value) => setPendingStatus(value)}
              />
            </div>
          )}
          {draft && (
            <>
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Change Status
                </label>
                <Select
                  value={pendingStatus || currentStatusValue || draft.status}
                  onValueChange={(newStatus) => setPendingStatus(newStatus)}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((option) => {
                      const statusKey =
                        canonicalStatusKey(option.value) || option.value;

                      return (
                        <SelectItem
                          key={option.value}
                          value={option.value}
                          disabled={option.disabled}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full",
                                STATUS_DOT_STYLES[statusKey] ||
                                  "bg-muted-foreground",
                              )}
                            />
                            <span>{option.label}</span>
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Notes (optional)
                </label>
                <Textarea
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Add a note about this status change..."
                  className="min-h-[60px] text-sm"
                />
              </div>
            </>
          )}
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={requestStatusClose}
          >
            {statusDirty || statusNoteDirty ? "Discard" : "Close"}
          </Button>
          <Button
            type="button"
            onClick={saveStatusDialog}
            disabled={statusSaving || saving}
          >
            {statusSaving ? (
              <>
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                Saving...
              </>
            ) : statusDirty || statusNoteDirty ? (
              "Save changes"
            ) : (
              "Done"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
