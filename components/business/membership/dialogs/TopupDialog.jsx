"use client";

import { useState } from "react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";
import PaymentSourcePicker, { sourceFields } from "./payment-source-picker";

export default function TopupDialog({ topup, onClose, saving, onSubmit }) {
  const [amount, setAmount] = useState("");
  const walletEnabled = useWalletEnabled();
  const [source, setSource] = useState("cash");

  if (!topup) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit?.(amount, sourceFields(source, walletEnabled));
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
<PaymentSourcePicker value={source} onChange={setSource} />
      </AsyncSubmitForm>
    </Modal>
  );
}
