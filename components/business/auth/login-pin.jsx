"use client";

/* The business user's login PIN: the profile card and the required first-time dialog. */

import { useEffect, useState } from "react";

import LoginPinForm from "@/components/common/login-pin-form";
import LoginPinSettings from "@/components/common/login-pin-settings";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/auth/phone-auth";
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
  const [account, setAccount] = useState(null);

  useEffect(() => {
    fetch("/api/business/me", { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setAccount({ hasPin: Boolean(data.user?.hasLoginPin), phone: data.user?.phone || "" }))
      .catch(() => {});
  }, []);

  if (!account) return null;

  return (
    <SettingsCard title="Login PIN">
      <LoginPinSettings
        hasPin={account.hasPin}
        phone={account.phone}
        requestOtp={requestLoginOtp}
        verifyOtp={verifyLoginOtp}
        save={savePin}
        onSaved={() => setAccount((current) => ({ ...current, hasPin: true }))}
      />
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
