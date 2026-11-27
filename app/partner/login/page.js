"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";
import { storePartnerSession } from "@/components/partner/partnerApi";
import { DEFAULT_PARTNER_RATES } from "@/components/partner/commission-plan";
import { PhoneInput } from "@/components/ui/phone-input";
import { normalizePhone } from "@/lib/phone";

/**
 * Partner portal login. OTP verifies first-time PIN setup and PIN recovery;
 * returning users can sign in directly with their phone and 6-digit PIN.
 */
export default function PartnerLoginPage() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [flow, setFlow] = useState("pin");
  const [resetPin, setResetPin] = useState(false);
  const [verifiedAccessToken, setVerifiedAccessToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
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

  const sendOtp = async () => {
    setError("");
    setFieldErrors({});

    if (!normalizePhone(cleanPhone)) {
      setFieldErrors({ phone: "Enter a valid phone number." });
      return;
    }

    setLoading(true);

    try {
      await requestLoginOtp(cleanPhone, { forPartner: true });
      setOtpSent(true);
    } catch (err) {
      setError(err?.message || "Could not send the OTP.");
    } finally {
      setLoading(false);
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
    if (!/^\d{6}$/.test(pin)) {
      setFieldErrors({ pin: "Enter your 6-digit PIN." });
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
        if (data.code === "pin_not_set") setFlow("otp");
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

    if (!/^\d{6}$/.test(pin)) {
      setFieldErrors({ pin: "PIN must contain exactly 6 digits." });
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
        <div className="text-center">
          <h1 className="text-2xl font-black text-slate-900">
            Indocia <span className="text-emerald-600">Partners</span>
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            {flow === "set-pin"
              ? "Create a 6-digit PIN for future sign-ins"
              : "Sign in to your partner dashboard"}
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

        <form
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
                setFieldErrors((current) => ({ ...current, phone: undefined }));
              }}
              disabled={otpSent || flow === "set-pin"}
              id="partner-login-phone"
              aria-invalid={fieldErrors.phone ? "true" : undefined}
              aria-describedby={fieldErrors.phone ? "partner-login-phone-error" : undefined}
              className="mt-1"
            />
            {fieldErrors.phone ? <p id="partner-login-phone-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.phone}</p> : null}
          </div>

          {flow === "pin" ? (
            <div>
              <label htmlFor="partner-login-pin" className="text-sm font-medium text-slate-700">6-digit PIN</label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={6}
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setFieldErrors((current) => ({ ...current, pin: undefined }));
                }}
                id="partner-login-pin"
                className="mt-1 w-full tracking-widest"
              />
              {fieldErrors.pin ? <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.pin}</p> : null}
            </div>
          ) : null}

          {flow === "set-pin" ? (
            <>
              <div>
                <label htmlFor="partner-new-pin" className="text-sm font-medium text-slate-700">Create 6-digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  value={pin}
                  onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  id="partner-new-pin"
                  className="mt-1 w-full tracking-widest"
                />
              </div>
              <div>
                <label htmlFor="partner-confirm-pin" className="text-sm font-medium text-slate-700">Confirm PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  id="partner-confirm-pin"
                  className="mt-1 w-full tracking-widest"
                />
                {fieldErrors.confirmPin ? <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.confirmPin}</p> : null}
              </div>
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

              <button
                type="button"
                onClick={sendOtp}
                className="mt-1 text-xs hover:underline border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              >
                Resend OTP
              </button>
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={
              loading ||
              (flow === "pin" && pin.length !== 6) ||
              (flow === "set-pin" && (pin.length !== 6 || confirmPin.length !== 6)) ||
              (flow === "otp" && otpSent && otp.length !== 6)
            }
            className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {flow === "pin"
              ? "Sign in with PIN"
              : flow === "set-pin"
                ? "Save PIN & sign in"
                : otpSent
                  ? "Verify OTP"
                  : "Send OTP"}
          </button>
        </form>

        {flow === "pin" ? (
          <div className="mt-4 flex justify-between text-xs">
            <button type="button" className="text-emerald-700 underline" onClick={() => { setFlow("otp"); setResetPin(false); }}>
              Sign in with OTP
            </button>
            <button type="button" className="text-emerald-700 underline" onClick={() => { setFlow("otp"); setResetPin(true); }}>
              Forgot PIN?
            </button>
          </div>
        ) : null}

        <p className="mt-6 text-center text-sm text-slate-500">
          Want to join?{" "}
          <Link
            href="/partner/register"
            className="font-semibold text-emerald-600 hover:underline"
          >
            Become a partner
          </Link>
        </p>
      </div>
    </div>
  );
}
