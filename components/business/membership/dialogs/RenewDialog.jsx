"use client";

import { useState } from "react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";

import { inr } from "../utils";

/* Renew a membership, optionally taking only part of the price now; the rest shows as due. */
export default function RenewDialog({ membership, price, busy, onCancel, onConfirm }) {
  const [paidNow, setPaidNow] = useState("");
  const [payFull, setPayFull] = useState(true);

  const name = membership?.customerName || membership?.customerPhone;
  const wallet = membership?.paymentType === "wallet";
  const paidValue = payFull || paidNow === "" ? price : Number(paidNow);
  const invalid = !payFull && paidNow !== "" && (!Number.isFinite(paidValue) || paidValue < 0 || paidValue > price);
  const due = Math.max(0, price - (Number.isFinite(paidValue) ? paidValue : 0));

  async function submit(event) {
    event.preventDefault();
    if (invalid) return;
    await onConfirm(payFull || paidNow === "" ? undefined : paidValue);
  }

  return (
    <Modal
      open
      onClose={onCancel}
      maxWidth="max-w-md"
      title="Renew this membership?"
      saveType="submit"
      formId="membership-renew-form"
      saving={busy}
      saveLabel="Confirm renewal"
    >
      <AsyncSubmitForm id="membership-renew-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Renew {name}'s {membership?.planName} membership for {inr(price)}.{" "}
          {wallet ? "The amount paid is charged from the customer's wallet." : "The amount paid is recorded as a counter payment."}
        </p>

        {price > 0 && (
          <div>
            <div className="flex items-center justify-between gap-2">
                <Label htmlFor="renew-paid-now">Amount paying now</Label>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={payFull}
                    onChange={(event) => {
                      setPayFull(event.target.checked);
                      if (event.target.checked) setPaidNow("");
                    }}
                  />
                  Paid in full
                </label>
              </div>
            <Input
              id="renew-paid-now"
              type="number"
              min="0"
              max={price}
              value={payFull ? "" : paidNow}
              disabled={payFull}
              onChange={(event) => setPaidNow(event.target.value)}
              placeholder={`Full ${inr(price)}`}
              className="mt-1"
            />
            {invalid ? (
              <p className="mt-1 text-xs text-danger">Enter an amount between 0 and {inr(price)}.</p>
            ) : (
              <p className={`mt-1 text-xs ${due > 0 ? "font-semibold text-danger" : "text-muted-foreground"}`}>
                {due > 0 ? `Due: ${inr(due)} of ${inr(price)}` : "Paid in full"}
              </p>
            )}
          </div>
        )}
      </AsyncSubmitForm>
    </Modal>
  );
}
