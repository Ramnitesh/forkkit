"use client";

import { useEffect, useState } from "react";
import { UserRound, Phone, ShieldQuestion, Loader2, CheckCircle2, XCircle, Gift } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { getReadableColor } from "@/lib/utils";
import { normalizePhone } from "@/lib/core/phone";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import {
  captureCouponCode,
  clearPendingCouponCode,
  readPendingCouponCode,
  cookieSession,
} from "@/lib/auth/customer-session";
import { inr } from "./format";

/* =========================================================
   LOGIN VIEW
========================================================= */

export function LoginView({ slug, onLoggedIn }) {
  const { primary } = useTenantTheme();

  /*
   * Written through the tenant-wide session rather than straight to storage,
   * so the account avatar in the corner updates on this same render instead of
   * waiting for the next navigation to notice.
   */
  const { adoptSession } = useStorefrontSession();

  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  /* Set when the visitor arrived on a shared ?ref= link, so the login
     screen can confirm the code is being claimed rather than silently
     applying it after the fact. */
  const [coupon, setCoupon] = useState(null);

  /* The code itself, editable by hand. Kept separate from `coupon` so
     typing into the box can correct a captured code rather than only
     showing one. */
  const [couponInput, setCouponInput] = useState("");
  const [couponField, setCouponField] = useState(false);
  /* "checking" | "valid" | "invalid" | null - drives the hint under the box.
     Without this the field is a black box: a typo would only surface at OTP
     verification, after they had already typed a phone number and waited
     for an SMS. */
  const [couponCheck, setCouponCheck] = useState(null);
  const [invitedBy, setInvitedBy] = useState(null);

  useEffect(() => {
    const captured = captureCouponCode(slug);

    if (captured) {
      /* A link already carries the code, so show the field open and
         pre-filled rather than making them hunt for it. */
      setCoupon(captured);
      setCouponInput(captured);
      setCouponField(true);
    }
  }, [slug]);

  /* Check the code against the store while they type. Debounced, and only
     once the field is long enough to plausibly be complete, so this does
     not fire a request per keystroke. */
  useEffect(() => {
    const code = couponInput.trim();

    if (code.length < 6) {
      setCouponCheck(null);
      setInvitedBy(null);

      return;
    }

    let cancelled = false;

    setCouponCheck("checking");

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/customer/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantSlug: slug, code }),
        });

        const data = await res.json().catch(() => ({}));

        if (cancelled) return;

        if (data.valid) {
          setCouponCheck("valid");
          setInvitedBy(data.invitedBy || null);
        } else {
          setCouponCheck("invalid");
          setInvitedBy(null);
        }
      } catch {
        /* A failed check must not block signup - the code is re-resolved
           server-side on verify anyway. Just stop showing a verdict. */
        if (!cancelled) setCouponCheck(null);
      }
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [couponInput, slug]);

  /* Whatever ends up in the box is what gets sent, whether it came from a
     link or was typed. Persist it so it survives the OTP step. */
  const commitCouponInput = () => {
    const clean = couponInput.trim().toUpperCase();

    if (!clean) {
      clearPendingCouponCode(slug);

      return;
    }

    try {
      localStorage.setItem(`indocia-coupon-${slug}`, clean);
    } catch {
      /* storage disabled - the code still goes out in this request */
    }
  };

  const sendOtp = async () => {
    const clean = normalizePhone(phone);

    if (!clean) {
      toast.error("Enter a valid mobile number");
      return;
    }

    setSending(true);

    try {
      /* Persist before the OTP round-trip so the typed code is still there
         when the user comes back to enter the OTP. */
      commitCouponInput();

      const res = await fetch("/api/customer/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: clean, tenantSlug: slug }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Unable to send OTP");

      setStep("otp");
      toast.success("OTP sent to your phone");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  };

  const verifyOtp = async () => {
    if (!code || code.length < 4) {
      toast.error("Enter the 6-digit OTP");
      return;
    }

    setVerifying(true);

    try {
      /* The server binds the code to the customer row - creating it if this
         is a first-time signup, or using the row guest checkout already made
         if it is not - and credits their bonus there. An
         already-redeemed customer is refused by the same one-per-account
         guard as everyone else, so re-logging in cannot claim a second one. */
      const couponCode = readPendingCouponCode(slug);

      const res = await fetch("/api/customer/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: normalizePhone(phone),
          code,
          tenantSlug: slug,
          ...(couponCode ? { couponCode } : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Invalid OTP");

      adoptSession({
        accessToken: cookieSession(data.customer),
        customer: data.customer,
      });

      /* The code has been spent either way - accepted or rejected - so it
         must not be offered again on a later visit. */
      clearPendingCouponCode(slug);

      if (data.coupon?.applied) {
        /* The bonus is credited server-side before this response, so saying
           "on the way" would be wrong - it is already spendable. Zero means
           the store runs a sharer-only program, so there is nothing to
           announce. */
        toast.success(
          data.coupon.bonusAmount > 0
            ? `Coupon applied - ${inr(data.coupon.bonusAmount)} added to your wallet`
            : "Coupon applied",
        );
      } else if (data.coupon?.message) {
        toast.error(data.coupon.message);
      } else {
        toast.success(
          `Welcome${data.customer?.name ? `, ${data.customer.name}` : ""}!`,
        );
      }

      onLoggedIn(data.customer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Card className="mx-auto w-full max-w-sm p-6">
      <div className="mb-5 flex items-center justify-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{
            background: primary,
            color: getReadableColor(primary),
          }}
        >
          <UserRound className="h-7 w-7" />
        </div>
      </div>

      <h1 className="text-center text-xl font-bold">
        {step === "phone" ? "Login to your account" : "Verify OTP"}
      </h1>

      <p className="mt-1 text-center text-sm text-muted-foreground">
        {step === "phone"
          ? "Use your phone number to continue"
          : `Enter the code sent to ${phone}`}
      </p>

      {coupon && (
        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-xs font-semibold text-green-800">
          <Gift className="h-3.5 w-3.5 shrink-0" />
          Coupon code <span className="font-mono">{coupon}</span> applied
        </div>
      )}

      <div className="mt-6 space-y-4">
        {step === "phone" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="customer-phone">Phone number</Label>
              <PhoneInput
                id="customer-phone"
                value={phone}
                onChange={setPhone}
                onKeyDown={(e) => e.key === "Enter" && sendOtp()}
              />
            </div>

            {/* =====================================================
                COUPON CODE

                Most people arrive via the shared link, which pre-fills this.
                But a coupon is usually forwarded as plain text - "use my
                code ABC123" on WhatsApp - and links get stripped, so the code
                has to be typeable by hand too. Without this the only way in
                was a link, and a forwarded code was a dead end.
            ===================================================== */}

            {couponField ? (
              <div className="space-y-2">
                <Label htmlFor="customer-coupon">
                  Coupon code
                  <span className="ml-1 font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>

                <Input
                  id="customer-coupon"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="ABC123"
                  className="font-mono uppercase tracking-widest"
                  value={couponInput}
                  maxLength={32}
                  onChange={(e) =>
                    setCouponInput(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 32),
                    )
                  }
                />

                <p className="text-xs text-muted-foreground">
                  {couponCheck === "checking" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Checking that code…
                    </span>
                  ) : couponCheck === "valid" ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-500">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {invitedBy
                        ? `Invited by ${invitedBy}`
                        : "Coupon code accepted"}
                    </span>
                  ) : couponCheck === "invalid" ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-destructive">
                      <XCircle className="h-3.5 w-3.5" />
                      That code isn&apos;t valid here - check it with your
                      friend
                    </span>
                  ) : couponInput ? (
                    "Keep typing…"
                  ) : (
                    "Got a code from a friend? Enter it here."
                  )}
                </p>

                {couponCheck === "valid" && (
                  <p className="text-xs text-muted-foreground">
                    Your wallet is credited as soon as you sign in, so you can
                    spend it on this order.
                  </p>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto w-full p-0 text-xs text-muted-foreground border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  onClick={() => {
                    setCouponField(false);
                    setCouponInput("");
                    setCouponCheck(null);
                    setInvitedBy(null);
                  }}
                >
                  Remove code
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCouponField(true)}
                className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
              >
                <Gift className="h-3.5 w-3.5" />
                Have a coupon code?
              </button>
            )}

            <Button
              className="w-full border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

              onClick={sendOtp}
              disabled={sending}
            >
              {sending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Phone className="mr-2 h-4 w-4" />
              )}
              Send OTP
            </Button>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="customer-otp">OTP code</Label>
              <Input
                id="customer-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                className="text-center text-lg tracking-[0.4em]"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                onKeyDown={(e) => e.key === "Enter" && verifyOtp()}
              />
            </div>

            <Button
              className="w-full border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

              onClick={verifyOtp}
              disabled={verifying}
            >
              {verifying ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ShieldQuestion className="mr-2 h-4 w-4" />
              )}
              Verify &amp; continue
            </Button>

            <Button
              variant="ghost"
              className="w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => {
                setStep("phone");
                setCode("");
              }}
            >
              Change number
            </Button>
          </>
        )}
      </div>

      <p className="mt-5 text-center text-xs text-muted-foreground">
        New here? You&apos;ll get an account automatically on first login.
      </p>
    </Card>
  );
}
