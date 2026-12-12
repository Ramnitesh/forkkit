"use client";

import { BellRing } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function PushPromptDialog({ push }) {
  const {
    pushPromptOpen,
    setPushPromptOpen,
    dismissPushPrompt,
    enablePushNotifications,
    pushBusy,
  } = push;

  return (
    <Dialog
      open={pushPromptOpen}
      onOpenChange={(open) => {
        if (!open) {
          dismissPushPrompt();
        } else {
          setPushPromptOpen(true);
        }
      }}
    >
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 sm:mx-0">
            <BellRing className="h-6 w-6" />
          </span>
          <DialogTitle className="text-center sm:text-left">
            Get business alerts
          </DialogTitle>
          <DialogDescription className="text-center sm:text-left">
            Receive new order, booking and payment notifications even when
            this page is in the background. Your browser will ask you to allow
            notifications.
            <span className="mt-2 block text-xs">
              On iPhone, add this website to your Home Screen first to receive
              background alerts.
            </span>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={dismissPushPrompt}
            disabled={pushBusy}
            className="h-9 rounded-md border px-4 text-sm font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={enablePushNotifications}
            disabled={pushBusy}
            className="h-9 rounded-md bg-primary px-4 text-sm font-semibold disabled:opacity-50 text-primary-foreground hover:bg-primary/90"
          >
            {pushBusy ? "Enabling..." : "Enable notifications"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
