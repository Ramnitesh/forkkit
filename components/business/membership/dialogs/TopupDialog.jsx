"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

export default function TopupDialog({ topup, onClose, saving, onSubmit }) {
  const [amount, setAmount] = useState("");
  const walletEnabled = useWalletEnabled();
  const [payment, setPayment] = useState("manual");

  if (!topup) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit?.(amount, walletEnabled ? payment : "manual");
  }

  return (
    <Modal
      open={Boolean(topup)}
      onClose={onClose}
      maxWidth="max-w-sm"
      title="Top up contribution"
      description={`${topup.customerName || topup.customerPhone} · ${topup.planName}`}
      saveType="submit"
      formId="membership-contribution-form"
      saving={saving}
      saveLabel="Add contribution"
    >
      <AsyncSubmitForm
        id="membership-contribution-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div>
          <Label>Amount ₹ *</Label>
          <Input
            type="number"
            min="0"
            autoFocus
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="1000"
            required
          />
        </div>
{walletEnabled && (
        <div>
          <Label>Payment</Label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPayment("manual")}
              className={`rounded-xl border px-3 py-2 text-sm font-medium ${payment === "manual" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
            >
              Cash / UPI at counter
            </button>
            <button
              type="button"
              onClick={() => setPayment("wallet")}
              className={`rounded-xl border px-3 py-2 text-sm font-medium ${payment === "wallet" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
            >
              <Wallet className="mr-1 inline h-3.5 w-3.5" />
              From wallet
            </button>
          </div>
        </div>
)}
      </AsyncSubmitForm>
    </Modal>
  );
}
