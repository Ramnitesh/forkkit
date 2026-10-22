"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";
import { storePartnerSession } from "@/components/partner/partnerApi";
import { DEFAULT_PARTNER_RATES } from "@/components/partner/commission-plan";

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

  const cleanPhone = phone.replace(/\D/g, "");

  const sendOtp = async () => {
    setError("");

    if (cleanPhone.length !== 10) {
      setError("Enter a valid 10-digit phone number.");
      return;
    }

    setLoading(true);

    try {
      await requestLoginOtp(cleanPhone, { requireUserExists: false });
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

    if (!otpSent) {
      await sendOtp();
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

          <p className="mt-1 text-sm text-slate-500">Sign in to your partner dashboard</p>

          <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-left text-xs text-emerald-800 ring-1 ring-emerald-100">
            <span className="font-bold">{rates.direct}% commission</span> on your direct
            referrals
            {rates.teamOwner + rates.manager > 0 ? (
              <>
                {" "}
                and <span className="font-bold">{rates.teamOwner + rates.manager}%</span> when
                your team refers
              </>
            ) : null}
            . Agents earn <span className="font-bold">{rates.agent}%</span>.
          </div>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Phone number</label>

            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              pattern="[0-9]*"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                setOtpSent(false);
                setOtp("");
              }}
              disabled={otpSent}
              placeholder="10-digit mobile number"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          {otpSent ? (
            <div>
              <label className="text-sm font-medium text-slate-700">OTP</label>

              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]*"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit code"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-widest focus:border-emerald-500 focus:outline-none"
              />

              <button
                type="button"
                onClick={sendOtp}
                className="mt-1 text-xs text-emerald-600 hover:underline"
              >
                Resend OTP
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {otpSent ? "Verify & sign in" : "Send OTP"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Want to join?{" "}
          <Link href="/partner/register" className="font-semibold text-emerald-600 hover:underline">
            Become a partner
          </Link>
        </p>
      </div>
    </div>
  );
}
