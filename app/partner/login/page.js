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
 * Partner portal login. Phone-OTP only, matching the merchant dashboard.
 * After the OTP is verified the same access token is exchanged at
 * /api/partner/login for a partner-scoped JWT.
 */
export default function PartnerLoginPage() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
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

  const submit = async (event) => {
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
        body: JSON.stringify({ phone: cleanPhone, accessToken }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Sign in failed.");
      }

      storePartnerSession(data.token, data.account);

      router.replace("/partner");
    } catch (err) {
      setError(err?.message || "Sign in failed.");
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
            Sign in to your partner dashboard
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

        <form onSubmit={submit} className="mt-6 space-y-4">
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
                setFieldErrors((current) => ({ ...current, phone: undefined }));
              }}
              disabled={otpSent}
              id="partner-login-phone"
              aria-invalid={fieldErrors.phone ? "true" : undefined}
              aria-describedby={fieldErrors.phone ? "partner-login-phone-error" : undefined}
              className="mt-1"
            />
            {fieldErrors.phone ? <p id="partner-login-phone-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.phone}</p> : null}
          </div>

          {otpSent ? (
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
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {otpSent ? "Verify & sign in" : "Send OTP"}
          </button>
        </form>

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
