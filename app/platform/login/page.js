"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import {
  requestPlatformLoginOtp,
  verifyPlatformLoginOtp,
} from "@/lib/platform-phone-auth";
import { normalizePhone } from "@/lib/phone";

const OTP_LENGTH = 6;

export default function PlatformLoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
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
      const response = await fetch("/api/platform/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, accessToken }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Platform sign-in failed.");
      }

      if (data.user?.role !== "admin" || data.user?.tenantId) {
        throw new Error("The verified account is not a platform administrator.");
      }

      router.replace("/platform");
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

        <form className="space-y-5" onSubmit={otpSent ? verifyOtp : sendOtp}>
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

          {otpSent && (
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

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}

          <Button className="w-full" type="submit" disabled={busy}>
            {busy
              ? "Please wait..."
              : otpSent
                ? "Verify and sign in"
                : "Send verification code"}
          </Button>
        </form>

        {otpSent && (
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

        <p className="text-center text-sm text-muted-foreground">
          Business account?{" "}
          <Link className="font-semibold text-primary underline" href="/business/login">
            Sign in here
          </Link>
        </p>
      </Card>
    </main>
  );
}
