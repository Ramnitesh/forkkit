"use client";

/*
 * Adjust one customer's wallet and points. Credit or debit is chosen first and
 * the amount is always positive; a reason is required, the balance after is
 * shown, and a second step confirms before anything is saved.
 */

import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import FilterChips from "@/components/common/filter-chips";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import Modal from "@/components/ui/modal";
import { authHeaders, inr } from "./wallet-format";

const REASONS = [
  ["", "Select a reason"],
  ["Cash top-up at counter", "Cash top-up at counter"],
  ["UPI / online top-up", "UPI / online top-up"],
  ["Refund", "Refund"],
  ["Goodwill credit", "Goodwill credit"],
  ["Correction", "Correction"],
  ["Other", "Other"],
];

export function AdjustWalletModal({ customer, onClose, onDone }) {
  const [kind, setKind] = useState("credit");
  const [amount, setAmount] = useState("");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const balance = Number(customer.walletBalance || 0);
  const currentPoints = Number(customer.points || 0);
  const money = Math.abs(Number(amount) || 0);
  const delta = kind === "credit" ? money : -money;
  const pointsDelta = Math.trunc(Number(points) || 0);
  const after = balance + delta;
  const pointsAfter = currentPoints + pointsDelta;

  const problem = (() => {
    if (!money && !pointsDelta) return "Enter a wallet amount or a points change.";
    if (!reason) return "Choose a reason.";
    if (reason === "Other" && !note.trim()) return "Add a note for this reason.";
    if (delta < 0 && after < 0) return `The customer only has ${inr(balance)} in the wallet.`;
    if (pointsAfter < 0) return `The customer only has ${currentPoints} points.`;
    return "";
  })();

  const submit = async () => {
    setSaving(true);

    try {
      const res = await fetch("/api/business/wallet/adjust", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          customerId: customer.id,
          walletDelta: money ? delta : undefined,
          pointsDelta: pointsDelta || undefined,
          reason: note.trim() && reason !== "Other" ? `${reason}: ${note.trim()}` : reason === "Other" ? note.trim() : reason,
        }),
      });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Customer updated");
      onDone();
    } catch (error) {
      toast.error(error.message);
      setSaving(false);
    }
  };

  const onSave = () => {
    if (problem) {
      toast.error(problem);
      return;
    }

    if (!confirming) {
      setConfirming(true);
      return;
    }

    return submit();
  };

  return (
    <Modal
      title={`Adjust wallet - ${customer.name || customer.phone}`}
      description={`Current balance ${inr(balance)} · ${currentPoints} points`}
      maxWidth="max-w-sm"
      onClose={onClose}
      onSave={onSave}
      onCancel={confirming ? () => setConfirming(false) : onClose}
      cancelLabel={confirming ? "Back" : "Cancel"}
      saving={saving}
      saveLabel={confirming ? "Confirm" : "Review"}
    >
      {confirming ? (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">Please confirm this change for {customer.name || customer.phone}.</p>
          {money > 0 && (
            <p className="flex justify-between">
              <span>Wallet {kind}</span>
              <b className={delta > 0 ? "text-success" : "text-danger"}>
                {delta > 0 ? "+" : "−"}
                {inr(money)}
              </b>
            </p>
          )}
          {pointsDelta !== 0 && (
            <p className="flex justify-between">
              <span>Points</span>
              <b>{pointsDelta > 0 ? `+${pointsDelta}` : pointsDelta}</b>
            </p>
          )}
          <p className="flex justify-between">
            <span>Reason</span>
            <b className="text-right">{reason === "Other" ? note.trim() : reason}</b>
          </p>
          {money > 0 && (
            <p className="flex justify-between border-t border-border pt-2">
              <span>New wallet balance</span>
              <b>{inr(after)}</b>
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <FormField label="Wallet">
            <FilterChips
              label="Transaction type"
              value={kind}
              onChange={setKind}
              options={[
                ["credit", "Credit (+)"],
                ["debit", "Debit (−)"],
              ]}
            />
          </FormField>

          <FormField label="Amount (₹)" htmlFor="wallet-amount">
            <Input
              id="wallet-amount"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="e.g. 500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </FormField>

          <FormField label="Points (+ / −)" htmlFor="points-delta" hint={pointsDelta ? `Points after: ${pointsAfter}` : undefined}>
            <Input
              id="points-delta"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 50 or -10"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
          </FormField>

          <SelectField form label="Reason" value={reason} onChange={setReason} options={REASONS} />

          {reason && (
            <FormField label={reason === "Other" ? "Note" : "Note (optional)"} htmlFor="adjust-note">
              <Input id="adjust-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add details" />
            </FormField>
          )}

          {money > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Balance after</span>
              <b className="tabular-nums">{inr(after)}</b>
            </div>
          )}

          {problem && (money > 0 || pointsDelta !== 0) && <p className="text-xs text-danger">{problem}</p>}
        </div>
      )}
    </Modal>
  );
}
