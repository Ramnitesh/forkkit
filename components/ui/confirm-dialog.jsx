"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function ConfirmDialog({
  open,
  title = "Are you sure?",
  message,
  confirmText = "Delete",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  destructive = true,
  busy = false,
}) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !busy) {
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onCancel, busy]);

  if (!open) return null;

  /* Shown over an open modal: that modal blocks clicks and screen readers everywhere outside it, so this goes
     straight under <body> (not hidden, as it appeared later) and takes clicks itself. */
  return createPortal(
    <div className="pointer-events-auto fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />

      {/* Dialog */}
      <Card className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="absolute right-4 top-4 rounded-full p-1.5 transition disabled:cursor-not-allowed disabled:opacity-50 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-6">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${ destructive ? "bg-rose-100" : "bg-indigo-100" }`}
            >
              {destructive ? (
                <AlertTriangle className="h-5 w-5 text-rose-600" />
              ) : (
                <AlertCircle className="h-5 w-5 text-indigo-600" />
              )}
            </div>

            <div className="pr-6">
              <h3 className="text-lg font-semibold text-slate-900">{title}</h3>

              <p className="mt-2 text-sm leading-5 text-slate-500">{message}</p>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={busy}
              className="rounded-xl border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              {cancelText}
            </Button>

            <Button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className={`rounded-xl ${
                destructive
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              }`}
            >
              {confirmText}
            </Button>
          </div>
        </div>
      </Card>
    </div>,
    document.body,
  );
}
