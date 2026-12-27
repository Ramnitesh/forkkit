"use client";

import { useState } from "react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";

import { inr } from "../utils";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";
import PaymentSourcePicker, { sourceFields } from "./payment-source-picker";

/* Take a payment against what a member still owes on their plan. */
export default function CollectDueDialog({ membership, busy, onCancel, onConfirm }) {
  const due = Number(membership?.due || 0);
  const [amount, setAmount] = useState(due > 0 ? String(due) : "");
  const walletEnabled = useWalletEnabled();
  const [source, setSource] = useState("cash");

  const value = Number(amount);
  const invalid = !Number.isFinite(value) || value <= 0;
  const left = Math.max(0, due - (Number.isFinite(value) ? value : 0));
  const extra = Math.max(0, (Number.isFinite(value) ? value : 0) - due);
  const name = membership?.customerName || membership?.customerPhone;

  async function submit(event) {
    event.preventDefault();
    if (invalid) return;
    await onConfirm({ amount: value, ...sourceFields(source, walletEnabled) });
  }

  return (
    <Modal
      open
      onClose={onCancel}
      maxWidth="max-w-md"
      title={due > 0 ? "Collect due" : "Collect more"}
      saveType="submit"
      formId="membership-collect-due-form"
      saving={busy}
      saveLabel="Record payment"
    >
      <AsyncSubmitForm id="membership-collect-due-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {due > 0 ? (
            <>{name} owes <span className="font-semibold text-danger">{inr(due)}</span> on {membership?.planName}.</>
          ) : (
            <>{name} has nothing due on {membership?.planName}. Any amount you collect is added as extra credit.</>
          )}
        </p>

        <div>
          <Label htmlFor="collect-due-amount">Amount received</Label>
          <Input
            id="collect-due-amount"
            type="number"
            min="0"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-1"
          />
          {invalid ? (
            <p className="mt-1 text-xs text-danger">Enter an amount greater than zero.</p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{left > 0 ? `${inr(left)} will still be due` : due <= 0 ? `${inr(extra)} is added as extra credit` : extra > 0 ? `Clears the due, and ${inr(extra)} is added as extra credit` : "Clears the due"}</p>
          )}
        </div>

<PaymentSourcePicker value={source} onChange={setSource} />
      </AsyncSubmitForm>
    </Modal>
  );
}
