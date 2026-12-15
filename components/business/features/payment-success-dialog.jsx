"use client";

import { CheckCircle2, PartyPopper } from "lucide-react";
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

/* Shown once a payment is confirmed and the features are already switched on. */
export function PaymentSuccessDialog({ celebration, formatMoney, onClose }) {
  if (!celebration) return null;

  const { features, amount } = celebration;
  const count = features.length;

  return (
    <Modal
      open
      onClose={onClose}
      showClose
      maxWidth="max-w-md"
      title="Payment successful"
      footer={
        <Button type="button" className="w-full" onClick={onClose}>
          Start using {count === 1 ? "it" : "them"}
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success-surface text-success">
          <PartyPopper className="h-8 w-8" />
        </span>
        <div>
          <h3 className="text-lg font-bold text-foreground">Congratulations!</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {count === 1 ? "Your feature is" : `Your ${count} features are`} now enabled
            {amount ? ` · ${formatMoney(amount)} paid` : ""}.
          </p>
        </div>

        <ul className="mt-1 w-full divide-y divide-border rounded-xl border border-border text-left">
          {features.map((label) => (
            <li key={label} className="flex items-center gap-2 px-3 py-2 text-sm text-foreground">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span className="shrink-0 text-xs font-semibold text-success">Active</span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
