"use client";

/* The business user's login PIN: the profile card and the required first-time dialog. */

import { useEffect, useState } from "react";

import LoginPinForm from "@/components/common/login-pin-form";
import Modal from "@/components/ui/modal";
import { SettingsCard } from "@/components/business/settings/settings-card";

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("indocia-token")}` });

async function savePin(body) {
  const res = await fetch("/api/business/user/pin", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  const data = await res.json();

  if (!res.ok) throw new Error(data.error || "Unable to save your PIN");
}

export function LoginPinCard() {
  const [hasPin, setHasPin] = useState(null);

  useEffect(() => {
    fetch("/api/business/me", { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setHasPin(Boolean(data.user?.hasLoginPin)))
      .catch(() => {});
  }, []);

  if (hasPin === null) return null;

  return (
    <SettingsCard title="Login PIN" description="Sign in with your mobile number and this PIN, without an OTP.">
      <LoginPinForm hasPin={hasPin} save={savePin} onSaved={() => setHasPin(true)} />
    </SettingsCard>
  );
}

export function RequiredPinDialog({ open, onSaved }) {
  if (!open) return null;

  return (
    <Modal
      open
      onClose={() => {}}
      showClose={false}
      footer={null}
      maxWidth="max-w-sm"
      title="Set your login PIN"
      description="You'll use it to sign in next time without waiting for an OTP."
    >
      <LoginPinForm hasPin={false} save={savePin} onSaved={onSaved} idPrefix="required-pin" />
    </Modal>
  );
}
