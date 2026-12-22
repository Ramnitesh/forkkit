"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import Modal from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { inr } from "./format";

const METHODS = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["other", "Other"],
];

/* Takes a payment against what the customer owes, outside a bill. */
export function CollectOutstandingDialog({ open, onClose, customer, onDone }) {
  const owed = Number(customer?.outstandingAmount || 0);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setAmount(String(owed));
      setMethod("cash");
      setNote("");
    }
  }, [open, owed]);

  const value = Math.round(Number(amount) * 100) / 100;
  const invalid = !(value > 0) || value > owed + 0.001;

  async function save() {
    if (invalid) {
      toast.error(`Enter an amount up to ${inr(owed)}`);
      return;
    }

    try {
      const token = localStorage.getItem("indocia-token");
      const response = await fetch(
        `/api/business/customers/${customer.id}/outstanding`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ amount: value, method, note: note.trim() || undefined }),
        },
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not record the payment");

      toast.success(`${inr(value)} collected`);
      onClose();
      onDone?.();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Collect outstanding"
      description={`${customer?.name || customer?.phone || "This customer"} owes ${inr(owed)}.`}
      maxWidth="max-w-md"
      placement="center"
      onSave={save}
      saveLabel="Record payment"
      saveDisabled={invalid}
    >
      <div className="space-y-3">
        <label className="block text-xs font-semibold text-foreground">
          Amount
          <Input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-1 h-10"
          />
          <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
            A part payment keeps the rest on their account.
          </span>
        </label>

        <div>
          <p className="mb-1 text-xs font-semibold text-foreground">Received by</p>
          <div className="grid grid-cols-4 gap-1.5">
            {METHODS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                aria-pressed={method === id}
                className={`h-10 rounded-lg border text-xs font-semibold ${
                  method === id
                    ? "border-primary/30 bg-primary/5 text-primary"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-xs font-semibold text-foreground">
          Note (optional)
          <Input
            value={note}
            maxLength={300}
            onChange={(event) => setNote(event.target.value)}
            className="mt-1 h-10"
          />
        </label>
      </div>
    </Modal>
  );
}
