"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { PinInput } from "@/components/ui/pin-input";
import {
  requestPlatformLoginOtp,
  verifyPlatformLoginOtp,
} from "@/lib/platform/platform-phone-auth";
import { PLATFORM_PIN_LENGTH, platformPinProblem } from "@/lib/platform/platform-pin.mjs";
import { normalizePhone } from "@/lib/core/phone";

const OTP_LENGTH = 6;

export default function PlatformLoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [useOtp, setUseOtp] = useState(false);
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  /* The verified OTP, held while a PIN is chosen. */
  const [pinSetupToken, setPinSetupToken] = useState("");
  const [resetPin, setResetPin] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    localStorage.removeItem("indocia-platform-token");
    localStorage.removeItem("indocia-platform-user");
  }, []);

  async function sendOtp(event) {
    event.preventDefault();
    setError("");

    if (!normalizePhone(phone)) {
      setError("Enter a valid mobile number.");
      return;
    }

    setBusy(true);

    try {
      await requestPlatformLoginOtp(phone);
      setOtp("");
      setOtpSent(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to send the verification code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signIn(credentials) {
    const response = await fetch("/api/platform/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, ...credentials }),
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Platform sign-in failed.");
    }

    if (data.requiresPinSetup) {
      setPinSetupToken(credentials.accessToken);
      setNewPin("");
      setConfirmPin("");
      return;
    }

    if (data.user?.role !== "admin" || data.user?.tenantId) {
      throw new Error("The verified account is not a platform administrator.");
    }

    router.replace("/platform");
  }

  async function submitPin(event) {
    event.preventDefault();
    setError("");

    if (!normalizePhone(phone)) {
      setError("Enter a valid mobile number.");
      return;
    }

    if (pin.length !== PLATFORM_PIN_LENGTH) {
      setError("Enter your 4-digit PIN.");
      return;
    }

    setBusy(true);

    try {
      await signIn({ pin });
    } catch (signInError) {
      setError(signInError.message || "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  function switchMethod() {
    setUseOtp(!useOtp);
    setOtpSent(false);
    setOtp("");
    setPin("");
    setNewPin("");
    setConfirmPin("");
    setPinSetupToken("");
    setResetPin(false);
    setError("");
  }

  async function savePin(event) {
    event.preventDefault();
    setError("");

    const problem = platformPinProblem(newPin);
    if (problem || newPin !== confirmPin) {
      setError(problem || "PINs do not match");
      return;
    }

    setBusy(true);

    try {
      await signIn({ accessToken: pinSetupToken, newPin });
    } catch (saveError) {
      setError(saveError.message || "Unable to save your PIN.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event) {
    event.preventDefault();
    setError("");

    if (otp.length !== OTP_LENGTH) {
      setError("Enter the complete 6-digit verification code.");
      return;
    }

    setBusy(true);

    try {
      const accessToken = await verifyPlatformLoginOtp(phone, otp);
      await signIn({ accessToken, ...(resetPin ? { setupPin: true } : {}) });
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Unable to verify your sign-in.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <Card className="w-full max-w-md space-y-6 p-6 sm:p-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold">Platform administrator</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in with the phone number registered to your platform account.
          </p>
        </div>

        <form className="space-y-5" onSubmit={pinSetupToken ? savePin : !useOtp ? submitPin : otpSent ? verifyOtp : sendOtp}>
          <div className="space-y-2">
            <Label htmlFor="platform-phone">Mobile number</Label>
            <PhoneInput
              id="platform-phone"
              name="tel-national"
              autoComplete="tel-national"
              value={phone}
              onChange={setPhone}
              disabled={otpSent || busy}
              required
            />
          </div>

          {!useOtp && (
            <PinInput
              id="platform-pin"
              label="4-digit PIN"
              value={pin}
              onChange={setPin}
              visible={pinVisible}
              onVisibleChange={setPinVisible}
              autoComplete="current-password"
              disabled={busy}
            />
          )}

          {otpSent && !pinSetupToken && (
            <>
              <p className="text-sm text-muted-foreground" role="status">
                If this number is registered to an active platform administrator,
                a verification code has been sent.
              </p>
              <div className="space-y-2">
                <Label htmlFor="platform-otp">6-digit verification code</Label>
                <Input
                  id="platform-otp"
                  name="one-time-code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={OTP_LENGTH}
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH))
                  }
                  disabled={busy}
                  required
                />
              </div>
            </>
          )}

          {pinSetupToken && (
            <>
              <p className="text-sm text-muted-foreground" role="status">
                Verified. Create a 4-digit PIN for your next sign-ins.
              </p>
              <PinInput
                id="platform-new-pin"
                label="New 4-digit PIN"
                value={newPin}
                onChange={setNewPin}
                visible={pinVisible}
                onVisibleChange={setPinVisible}
                disabled={busy}
              />
              <PinInput
                id="platform-confirm-pin"
                label="Confirm PIN"
                value={confirmPin}
                onChange={setConfirmPin}
                visible={pinVisible}
                onVisibleChange={setPinVisible}
                disabled={busy}
              />
            </>
          )}

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}

          <Button className="w-full" type="submit" disabled={busy}>
            {busy
              ? "Please wait..."
              : pinSetupToken
                ? "Save PIN and sign in"
                : !useOtp
                ? "Sign in"
                : otpSent
                ? "Verify and sign in"
                : "Send verification code"}
          </Button>
        </form>

        {!useOtp && (
          <button
            type="button"
            className="w-full text-center text-sm text-primary underline"
            onClick={() => {
              switchMethod();
              setResetPin(true);
            }}
            disabled={busy}
          >
            Forgot PIN?
          </button>
        )}

        <button
          type="button"
          className="w-full text-center text-sm text-primary underline"
          onClick={switchMethod}
          disabled={busy}
        >
          {useOtp ? "Sign in with PIN" : "Sign in with OTP instead"}
        </button>

        {otpSent && !pinSetupToken && (
          <button
            type="button"
            className="flex w-full items-center justify-center gap-2 text-sm text-primary underline"
            onClick={() => {
              setOtpSent(false);
              setOtp("");
              setError("");
            }}
            disabled={busy}
          >
            <ArrowLeft className="h-4 w-4" />
            Change phone number
          </button>
        )}
      </Card>
    </main>
  );
}
