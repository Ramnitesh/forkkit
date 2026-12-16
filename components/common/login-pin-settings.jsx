"use client";

/*
 * The profile's login PIN: one button until it is wanted. A forgotten current
 * PIN is replaced after an OTP to the signed-in person's own number.
 *
 * `save` receives { newPin } plus either currentPin or accessToken.
 */

import { useState } from "react";
import { toast } from "sonner";

import LoginPinForm from "@/components/common/login-pin-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPinSettings({ hasPin, phone, requestOtp, verifyOtp, save, onSaved }) {
  /* closed | form | otp | reset */
  const [step, setStep] = useState("closed");
  const [code, setCode] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [busy, setBusy] = useState(false);

  function close() {
    setStep("closed");
    setCode("");
    setAccessToken("");
  }

  async function run(task, failure) {
    setBusy(true);

    try {
      await task();
    } catch (error) {
      toast.error(error.message || failure);
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () =>
    run(async () => {
      await requestOtp(phone);
      setCode("");
      setStep("otp");
      toast.success(`OTP sent to ${phone}`);
    }, "Unable to send OTP");

  const checkCode = (event) => {
    event.preventDefault();

    run(async () => {
      setAccessToken(await verifyOtp(phone, code));
      setStep("reset");
    }, "Invalid or expired OTP");
  };

  function saved() {
    close();
    onSaved?.();
  }

  if (step === "closed") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{hasPin ? "PIN is set" : "No PIN yet"}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setStep("form")}>
          {hasPin ? "Change PIN" : "Set PIN"}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-xs space-y-3">
      {step === "form" && (
        <LoginPinForm hasPin={hasPin} save={save} onSaved={saved} onForgot={phone ? sendCode : undefined} />
      )}

      {step === "otp" && (
        <form onSubmit={checkCode} className="space-y-3">
          <div>
            <Label htmlFor="pin-reset-otp">OTP sent to {phone}</Label>
            <Input
              id="pin-reset-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className="mt-1.5 tracking-[0.3em]"
            />
          </div>
          <Button type="submit" variant="primary" className="w-full" disabled={busy || code.length !== 6}>
            {busy ? "Verifying..." : "Verify OTP"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={sendCode}>
            Resend OTP
          </Button>
        </form>
      )}

      {step === "reset" && (
        <LoginPinForm
          hasPin={false}
          save={(body) => save({ ...body, accessToken })}
          onSaved={saved}
          idPrefix="reset-pin"
        />
      )}

      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={close}>
        Cancel
      </Button>
    </div>
  );
}
