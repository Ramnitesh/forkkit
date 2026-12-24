"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";
import Modal from "@/components/ui/modal";
import { apiJson } from "@/lib/pos/api";
import { inr } from "@/components/pos/shared/pos-utils";

const SOURCES = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
];

/* Change the customer's name without leaving the bill. */
export function RenameCustomerDialog({ customer, onClose, onSaved }) {
  const [name, setName] = useState(customer?.name || "");
  const [saving, setSaving] = useState(false);

  async function save() {
    const next = name.trim();

    if (!next) return toast.error("Name cannot be empty");
    if (next === (customer.name || "")) return onClose();

    setSaving(true);

    try {
      await apiJson(`/api/business/customers/${customer.id}`, { method: "PATCH", body: JSON.stringify({ name: next }) });
      toast.success("Customer name updated");
      onSaved({ name: next });
      onClose();
    } catch (error) {
      toast.error(error.message);
      setSaving(false);
    }
  }

  return (
    <Modal open title="Edit customer name" description={customer.phone} maxWidth="max-w-sm" onClose={onClose} onSave={save} saving={saving} saveLabel="Save">
      <FormField label="Name">
        <Input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && save()} />
      </FormField>
    </Modal>
  );
}

/* Add money to the customer's wallet from the register, so a new customer can be topped up before paying. */
export function WalletTopupDialog({ customer, balance = 0, onClose, onSaved }) {
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("cash");
  const [saving, setSaving] = useState(false);

  const value = Number(amount);

  async function save() {
    if (!(value > 0)) return toast.error("Enter an amount greater than zero");

    setSaving(true);

    try {
      await apiJson("/api/business/wallet/adjust", {
        method: "POST",
        body: JSON.stringify({
          customerId: customer.id,
          walletDelta: value,
          reason: `${source === "upi" ? "UPI" : source === "card" ? "Card" : "Cash"} top-up at counter`,
        }),
      });
      toast.success(`${inr(value)} added to wallet`);
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error.message);
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title="Add to wallet"
      description={`${customer.name || customer.phone} · balance ${inr(balance)}`}
      maxWidth="max-w-sm"
      onClose={onClose}
      onSave={save}
      saving={saving}
      saveLabel="Add money"
    >
      <div className="space-y-3">
        <FormField label="Amount ₹">
          <Input autoFocus type="number" min="0" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="500" />
        </FormField>
        <div className="grid grid-cols-3 gap-2">
          {SOURCES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSource(key)}
              className={`rounded-xl border px-2 py-2 text-sm font-medium ${source === key ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
