"use client";

import { useState } from "react";
import { toast } from "sonner";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Button } from "@/components/ui/button";
import { PinInput } from "@/components/ui/pin-input";

/*
 * Set or change the 4-digit login PIN. `save` receives { currentPin?, newPin }
 * and throws with the server's message when it is refused.
 */
export default function LoginPinForm({ hasPin, save, onSaved, onForgot, idPrefix = "login-pin" }) {
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  const complete = newPin.length === 4 && confirmPin.length === 4 && (!hasPin || currentPin.length === 4);

  async function submit(event) {
    event.preventDefault();

    if (newPin !== confirmPin) {
      toast.error("PINs do not match");
      return;
    }

    setBusy(true);

    try {
      await save(hasPin ? { currentPin, newPin } : { newPin });
      toast.success("PIN saved. Use it the next time you sign in.");
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      onSaved?.();
    } catch (error) {
      toast.error(error.message || "Unable to save your PIN");
    } finally {
      setBusy(false);
    }
  }

  const field = (id, label, value, onChange) => (
    <PinInput
      id={`${idPrefix}-${id}`}
      label={label}
      value={value}
      onChange={onChange}
      visible={visible}
      onVisibleChange={setVisible}
      autoComplete={id === "current" ? "current-password" : "new-password"}
      disabled={busy}
    />
  );

  return (
    <AsyncSubmitForm onSubmit={submit} className="max-w-xs space-y-4">
      {hasPin && field("current", "Current PIN", currentPin, setCurrentPin)}
      {field("new", "New 4-digit PIN", newPin, setNewPin)}
      {field("confirm", "Confirm new PIN", confirmPin, setConfirmPin)}
      <Button type="submit" variant="primary" className="w-full" disabled={busy || !complete}>
        {busy ? "Saving..." : hasPin ? "Change PIN" : "Set PIN"}
      </Button>
      {hasPin && onForgot && (
        <button type="button" onClick={onForgot} className="text-xs font-semibold text-primary hover:underline">
          Forgot current PIN?
        </button>
      )}
    </AsyncSubmitForm>
  );
}
