"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";

import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";
import { storePartnerSession } from "@/components/partner/partnerApi";
import { DEFAULT_PARTNER_RATES } from "@/components/partner/commission-plan";
import { PhoneInput } from "@/components/ui/phone-input";
import { normalizePhone } from "@/lib/phone";

/**
 * Partner application. Phone-verified so a referral code cannot be
 * squatted; whether the account is usable immediately or waits for an
 * admin is decided server-side by the platform's approval setting.
 */
export default function PartnerRegisterPage() {
  const router = useRouter();

  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [done, setDone] = useState(null);

  /* The pitch quotes the admin's live commission plan. */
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

  const cleanPhone = form.phone;

  const update = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  };

  const sendOtp = async () => {
    setError("");
    setFieldErrors({});

    if (form.name.trim().length < 2) {
      setFieldErrors({ name: "Enter your full name." });
      return;
    }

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

      const res = await fetch("/api/partner/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: cleanPhone,
          email: form.email.trim() || null,
          accessToken,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Registration failed.");
      }

      if (data.pendingApproval) {
        setDone({ ...data.account, pendingApproval: true });
        return;
      }

      /* Auto-approved: start a session straight away. */
      const loginRes = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, accessToken }),
      });

      const loginData = await loginRes.json().catch(() => ({}));

      if (loginRes.ok && loginData.token) {
        storePartnerSession(loginData.token, loginData.account);
        router.replace("/partner");
        return;
      }

      router.replace("/partner/login");
    } catch (err) {
      setError(err?.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-xl">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />

          <h1 className="mt-4 text-xl font-black text-slate-900">
            Application received
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Your partner account is pending approval. Your referral code is
            ready and will start attributing merchants once an admin approves
            you.
          </p>

          <div className="mt-4 rounded-lg bg-slate-100 px-4 py-3 font-mono text-lg font-bold tracking-widest text-slate-800">
            {done.referralCode}
          </div>

          <Link
            href="/partner/login"
            className="mt-6 inline-block rounded-lg px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <div className="text-center">
          <h1 className="text-2xl font-black text-slate-900">
            Become a partner
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Earn commission on every merchant you bring to Indocia.
          </p>

          <div className="mt-4 space-y-1 rounded-lg bg-emerald-50 px-3 py-2 text-left text-xs text-emerald-800 ring-1 ring-emerald-100">
            <div>
              <span className="font-bold">{rates.direct}%</span> on your direct
              referrals
            </div>

            {rates.teamOwner + rates.manager > 0 ? (
              <div>
                <span className="font-bold">
                  {rates.teamOwner + rates.manager}%
                </span>{" "}
                on your team&apos;s referrals - build a team and earn without
                selling
              </div>
            ) : null}

            <div>
              Agents you add earn{" "}
              <span className="font-bold">{rates.agent}%</span> on theirs
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="partner-register-name" className="text-sm font-medium text-slate-700">
              Your name
            </label>

            <input
              type="text"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              disabled={otpSent}
              placeholder="Full name"
              id="partner-register-name"
              aria-invalid={fieldErrors.name ? "true" : undefined}
              aria-describedby={fieldErrors.name ? "partner-register-name-error" : undefined}
              className="mt-1 w-full"
            />
            {fieldErrors.name ? <p id="partner-register-name-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.name}</p> : null}
          </div>

          <div>
            <label htmlFor="partner-register-phone" className="text-sm font-medium text-slate-700">
              Phone number
            </label>

            <PhoneInput
              value={form.phone}
              onChange={(nextPhone) => {
                update("phone", nextPhone);
                setOtpSent(false);
                setOtp("");
              }}
              disabled={otpSent}
              id="partner-register-phone"
              aria-invalid={fieldErrors.phone ? "true" : undefined}
              aria-describedby={fieldErrors.phone ? "partner-register-phone-error" : undefined}
              className="mt-1"
            />
            {fieldErrors.phone ? <p id="partner-register-phone-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.phone}</p> : null}
          </div>

          <div>
            <label htmlFor="partner-register-email" className="text-sm font-medium text-slate-700">
              Email <span className="text-slate-400">(optional)</span>
            </label>

            <input
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              disabled={otpSent}
              placeholder="you@example.com"
              id="partner-register-email"
              className="mt-1 w-full"
            />
          </div>

          {otpSent ? (
            <div>
              <label htmlFor="partner-register-otp" className="text-sm font-medium text-slate-700">OTP</label>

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
                id="partner-register-otp"
                aria-invalid={fieldErrors.otp ? "true" : undefined}
                aria-describedby={fieldErrors.otp ? "partner-register-otp-error" : undefined}
                className="mt-1 w-full tracking-widest"
              />
              {fieldErrors.otp ? <p id="partner-register-otp-error" className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.otp}</p> : null}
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
            {otpSent ? "Verify & register" : "Send OTP"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already a partner?{" "}
          <Link
            href="/partner/login"
            className="font-semibold text-emerald-600 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
