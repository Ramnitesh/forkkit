"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";

import { inr } from "../utils";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

/* Take a payment against what a member still owes on their plan. */
export default function CollectDueDialog({ membership, busy, onCancel, onConfirm }) {
  const due = Number(membership?.due || 0);
  const [amount, setAmount] = useState(String(due));
  const walletEnabled = useWalletEnabled();
  const [paymentType, setPaymentType] = useState("manual");

  const value = Number(amount);
  const invalid = !Number.isFinite(value) || value <= 0 || value > due;
  const left = Math.max(0, due - (Number.isFinite(value) ? value : 0));
  const name = membership?.customerName || membership?.customerPhone;

  async function submit(event) {
    event.preventDefault();
    if (invalid) return;
    await onConfirm({ amount: value, paymentType: walletEnabled ? paymentType : "manual" });
  }

  return (
    <Modal
      open
      onClose={onCancel}
      maxWidth="max-w-md"
      title="Collect due"
      saveType="submit"
      formId="membership-collect-due-form"
      saving={busy}
      saveLabel="Record payment"
    >
      <AsyncSubmitForm id="membership-collect-due-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {name} owes <span className="font-semibold text-danger">{inr(due)}</span> on {membership?.planName}.
        </p>

        <div>
          <Label htmlFor="collect-due-amount">Amount received</Label>
          <Input
            id="collect-due-amount"
            type="number"
            min="0"
            max={due}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-1"
          />
          {invalid ? (
            <p className="mt-1 text-xs text-danger">Enter an amount up to {inr(due)}.</p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{left > 0 ? `${inr(left)} will still be due` : "Clears the due"}</p>
          )}
        </div>

{walletEnabled && (
        <div>
          <Label>Payment</Label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {[
              ["manual", "Cash / UPI at counter"],
              ["wallet", "From wallet"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPaymentType(key)}
                className={`rounded-xl border px-3 py-2 text-sm font-medium ${paymentType === key ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
              >
                {key === "wallet" && <Wallet className="mr-1 inline h-3.5 w-3.5" />}
                {label}
              </button>
            ))}
          </div>
        </div>
)}
      </AsyncSubmitForm>
    </Modal>
  );
}
