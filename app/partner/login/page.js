"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";
import { storePartnerSession } from "@/components/partner/partnerApi";
import { DEFAULT_PARTNER_RATES } from "@/components/partner/commission-plan";
import { PhoneInput } from "@/components/ui/phone-input";
import { PinInput } from "@/components/ui/pin-input";
import { Button } from "@/components/ui/button";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { normalizePhone } from "@/lib/phone";

const PIN_LENGTH = 4;
const PIN_PATTERN = new RegExp(`^\\d{${PIN_LENGTH}}$`);

/**
 * Partner portal login. OTP verifies first-time PIN setup and PIN recovery;
 * returning users can sign in directly with their phone and 4-digit PIN.
 */
export default function PartnerLoginPage() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinVisible, setPinVisible] = useState(false);
  const [flow, setFlow] = useState("pin");
  const [resetPin, setResetPin] = useState(false);
  const [verifiedAccessToken, setVerifiedAccessToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  /* The plan headline is fetched from the admin's commission settings; the
   * default keeps the pitch on screen if the request fails. */
  const [rates, setRates] = useState(DEFAULT_PARTNER_RATES);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch("/api/partner/rates", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));

        if (!cancelled && data?.rates) setRates(data.rates);
      } catch {
        /* keep the defaults */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const cleanPhone = phone;

  const backToPin = () => {
    setFlow("pin");
    setResetPin(false);
    setOtpSent(false);
    setOtp("");
    setPin("");
  };

  const backToLogin = () => {
    setFlow("otp");
    setResetPin(false);
    setVerifiedAccessToken("");
    setOtpSent(false);
    setOtp("");
    setPin("");
    setConfirmPin("");
  };

  const changeOtpPhone = () => {
    setOtpSent(false);
    setOtp("");
    setFieldErrors({});
    setError("");
  };

  const sendOtp = async ({ resend = false } = {}) => {
    setError("");
    setFieldErrors({});

    if (!normalizePhone(cleanPhone)) {
      setFieldErrors({ phone: "Enter a valid phone number." });
      return;
    }

    if (resend) setResendingOtp(true);
    else setLoading(true);

    try {
      await requestLoginOtp(cleanPhone, { forPartner: true });
      setOtpSent(true);
    } catch (err) {
      setError(err?.message || "Could not send the OTP.");
    } finally {
      if (resend) setResendingOtp(false);
      else setLoading(false);
    }
  };

  const finishLogin = (data) => {
    storePartnerSession(data.token, data.account);
    router.replace("/partner");
  };

  const submitOtp = async (event) => {
    event.preventDefault();
    setError("");
    setFieldErrors({});

    if (!otpSent) {
      await sendOtp();
      return;
    }

    if (otp.length !== 6) {
      setFieldErrors({ otp: "Enter the 6-digit code we sent you." });
      return;
    }

    setLoading(true);
    setVerifyingOtp(true);

    try {
      const accessToken = await verifyLoginOtp(cleanPhone, otp);

      const res = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          accessToken,
          setupPin: resetPin,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Sign in failed.");
      }

      if (data.requiresPinSetup) {
        setVerifiedAccessToken(accessToken);
        setPin("");
        setConfirmPin("");
        setFlow("set-pin");
        return;
      }

      finishLogin(data);
    } catch (err) {
      setError(err?.message || "Sign in failed.");
    } finally {
      setVerifyingOtp(false);
      setLoading(false);
    }
  };

  const submitPin = async (event) => {
    event.preventDefault();
    setError("");
    setFieldErrors({});

    if (!normalizePhone(cleanPhone)) {
      setFieldErrors({ phone: "Enter a valid phone number." });
      return;
    }
    if (!PIN_PATTERN.test(pin)) {
      setFieldErrors({ pin: "Enter your 4-digit PIN." });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, pin }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.code === "pin_not_set") {
          setFlow("otp");
          setResetPin(true);
          setOtpSent(false);
          setError("No PIN is set yet. Verify your mobile with an OTP, then create a 4-digit PIN.");
          return;
        }
        throw new Error(data.error || "Sign in failed.");
      }
      finishLogin(data);
    } catch (err) {
      setError(err?.message || "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  const savePin = async (event) => {
    event.preventDefault();
    setError("");
    setFieldErrors({});

    if (!PIN_PATTERN.test(pin)) {
      setFieldErrors({ pin: "PIN must contain exactly 4 digits." });
      return;
    }
    if (pin !== confirmPin) {
      setFieldErrors({ confirmPin: "PINs do not match." });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          accessToken: verifiedAccessToken,
          pin,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not save your PIN.");
      finishLogin(data);
    } catch (err) {
      setError(err?.message || "Could not save your PIN.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <span aria-hidden="true">←</span> Back to home
        </Link>
        <div className="text-center">
          <h1 className="text-2xl font-black text-slate-900">
            Indocia <span className="text-emerald-600">Partners</span>
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            {flow === "set-pin"
              ? "OTP verified. Create and confirm a 4-digit PIN. Next time, sign in without requesting an OTP."
              : flow === "otp" && otpSent
                ? `Enter the 6-digit OTP sent to ${cleanPhone}.`
                : flow === "otp"
                  ? resetPin
                    ? "Forgot your PIN? Verify your mobile with an OTP to create a new PIN."
                    : "First time signing in? Choose “Sign in with OTP” below to verify your mobile and create a PIN."
                  : "Enter your mobile number and 4-digit PIN to sign in. New partner? Use the OTP option or sign up below."}
          </p>

          <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-left text-xs text-emerald-800 ring-1 ring-emerald-100">
            <span className="font-bold">{rates.direct}% commission</span> on
            your direct referrals
            {rates.teamOwner + rates.manager > 0 ? (
              <>
                {" "}
                and{" "}
                <span className="font-bold">
                  {rates.teamOwner + rates.manager}%
                </span>{" "}
                when your team refers
              </>
            ) : null}
            . Agents earn <span className="font-bold">{rates.agent}%</span>.
          </div>
        </div>

        <AsyncSubmitForm
          onSubmit={
            flow === "pin" ? submitPin : flow === "set-pin" ? savePin : submitOtp
          }
          className="mt-6 space-y-4"
        >
          <div>
            <label htmlFor="partner-login-phone" className="text-sm font-medium text-slate-700">
              Phone number
            </label>

            <PhoneInput
              value={phone}
              onChange={(nextPhone) => {
                setPhone(nextPhone);
                setOtpSent(false);
                setOtp("");
                setPin("");
                setConfirmPin("");
                setResetPin(false);
                setError("");
                setFieldErrors((current) => ({ ...current, phone: undefined }));
              }}
              disabled={otpSent || flow === "set-pin"}
              id="partner-login-phone"
              name="tel-national"
              autoComplete="tel-national"
              aria-invalid={fieldErrors.phone ? "true" : undefined}
              aria-describedby={fieldErrors.phone ? "partner-login-phone-error" : undefined}
              className="mt-1"
            />
            {fieldErrors.phone ? <p id="partner-login-phone-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.phone}</p> : null}
          </div>

          {flow === "pin" ? (
            <>
              <PinInput id="partner-login-pin" label="4-digit PIN" value={pin} onChange={(value) => { setPin(value); setFieldErrors((current) => ({ ...current, pin: undefined })); }} visible={pinVisible} onVisibleChange={setPinVisible} autoComplete="current-password" />
              {fieldErrors.pin ? <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.pin}</p> : null}
            </>
          ) : null}

          {flow === "set-pin" ? (
            <>
              <PinInput id="partner-new-pin" label="Create 4-digit PIN" value={pin} onChange={setPin} visible={pinVisible} onVisibleChange={setPinVisible} />
              <PinInput id="partner-confirm-pin" label="Confirm PIN" value={confirmPin} onChange={(value) => { setConfirmPin(value); setFieldErrors((current) => ({ ...current, confirmPin: undefined })); }} visible={pinVisible} onVisibleChange={setPinVisible} />
              {fieldErrors.confirmPin ? <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.confirmPin}</p> : null}
            </>
          ) : null}

          {flow === "otp" && otpSent ? (
            <div>
              <label htmlFor="partner-login-otp" className="text-sm font-medium text-slate-700">OTP</label>

              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]*"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setFieldErrors((current) => ({ ...current, otp: undefined }));
                }}
                placeholder="6-digit code"
                id="partner-login-otp"
                aria-invalid={fieldErrors.otp ? "true" : undefined}
                aria-describedby={fieldErrors.otp ? "partner-login-otp-error" : undefined}
                className="mt-1 w-full tracking-widest"
              />
              {fieldErrors.otp ? <p id="partner-login-otp-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.otp}</p> : null}

              <Button
                type="button"
                onClick={() => sendOtp({ resend: true })}
                variant="secondary"
                size="sm"
                className="mt-1 text-xs"
                disabled={loading || resendingOtp}
                loadingText="Sending..."
              >
                Resend OTP
              </Button>
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={
              loading ||
              resendingOtp ||
              (flow === "pin" && pin.length !== PIN_LENGTH) ||
              (flow === "set-pin" &&
                (pin.length !== PIN_LENGTH || confirmPin.length !== PIN_LENGTH)) ||
              (flow === "otp" && otpSent && otp.length !== 6)
            }
            className="h-11 w-full rounded-lg px-4 text-sm font-semibold"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading
              ? flow === "pin"
                ? "Signing in..."
                : flow === "set-pin"
                  ? "Saving PIN..."
                  : verifyingOtp
                    ? "Verifying OTP..."
                    : "Sending OTP..."
              : flow === "pin"
                ? "Sign in with PIN"
                : flow === "set-pin"
                  ? "Save PIN & sign in"
                  : otpSent
                    ? "Verify OTP"
                    : "Send OTP"}
          </Button>
        </AsyncSubmitForm>

        {flow === "pin" ? (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              className="h-11 w-full rounded-lg border border-emerald-700 px-4 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
              onClick={() => { setError(""); setResetPin(false); setOtpSent(false); setFlow("otp"); }}
            >
              First time? Sign in with OTP
            </button>
            <button type="button" className="block w-full text-center text-sm text-slate-600 underline" onClick={() => { setError(""); setFlow("otp"); setResetPin(true); setOtpSent(false); }}>
              Forgot PIN?
            </button>
          </div>
        ) : null}
        {flow === "otp" && !otpSent ? (
          <div className="mt-4 flex justify-between text-sm">
            <button type="button" className="text-emerald-700 underline" onClick={() => setFlow("pin")}>
              Already have a PIN? Sign in
            </button>
            {resetPin ? (
              <Link href="/partner/register" className="text-emerald-700 underline">
                New Here? Sign up with OTP
              </Link>
            ) : (
              <button type="button" className="text-emerald-700 underline" onClick={() => { setResetPin(true); }}>
                Forgot PIN?
              </button>
            )}
          </div>
        ) : null}
        {flow === "otp" && otpSent ? (
          <div className="mt-4 flex justify-between text-sm">
            <button type="button" className="text-emerald-700 underline" onClick={changeOtpPhone} disabled={loading || resendingOtp}>
              Change number
            </button>
            <button type="button" className="text-emerald-700 underline" onClick={backToPin} disabled={loading || resendingOtp}>
              Back to PIN sign-in
            </button>
          </div>
        ) : null}
        {flow === "set-pin" ? (
          <button type="button" className="mt-4 w-full text-sm text-emerald-700 underline" onClick={backToLogin} disabled={loading}>
            Back to sign in
          </button>
        ) : null}

        <p className="mt-6 text-center text-sm text-slate-500">
          Want to join?{" "}
          <Link
            href="/partner/register"
            className="font-semibold text-emerald-600 hover:underline"
          >
            Sign up with OTP
          </Link>
        </p>
      </div>
    </div>
  );
}
