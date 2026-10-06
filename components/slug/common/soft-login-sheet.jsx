"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";

import { Loader2, Phone, ShieldQuestion, UserRound } from "lucide-react";

import { toast } from "sonner";

import {
  clearPendingReferralCode,
  readPendingReferralCode,
} from "@/lib/customer-session";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * Soft login: prove a mobile number in a sheet, in place, then carry on.
 *
 * A customer reaching the checkout or the booking form does not have an
 * account and did not ask for one. Sending them to a login page would throw
 * away the cart they just filled in, so identity is settled here instead,
 * immediately before the action that needs it — the same phone, the same
 * tenant, the same two OTP endpoints the account screen uses. There is
 * deliberately no second OTP system here: the code has to prove control of the
 * number, which means it has to go through the one verifier.
 *
 * The name is asked last and only when the verified account has none. Asking
 * earlier would tell anyone who mistyped into a real customer's number that it
 * was one, before they had proved anything.
 */
export default function SoftLoginSheet({
  slug,
  request,
  onOpenChange,
  onAdoptSession,
}) {
  const { primary } = useTenantTheme();

  const open = Boolean(request);

  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  /*
   * Held between the OTP result and the name step: the name is only needed
   * when there is no name, and by then the token that authorizes saving one has
   * to survive the step boundary.
   */
  const [pending, setPending] = useState(null);

  /* Every request starts from the top, with whatever the caller already knew. */
  useEffect(() => {
    if (!request) return;

    setStep("phone");
    setPhone(
      String(request.initialPhone || "")
        .replace(/\D/g, "")
        .slice(0, 10),
    );
    setCode("");
    setName("");
    setError(null);
    setPending(null);
  }, [request]);

  const sendOtp = async () => {
    const clean = phone.replace(/\D/g, "");

    if (clean.length !== 10) {
      setError("Enter a valid 10-digit mobile number");

      return;
    }

    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/customer/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: clean, tenantSlug: slug }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Unable to send OTP");

      setPhone(clean);
      setStep("otp");

      toast.success(`OTP sent to +91 ${clean}`);
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setSending(false);
    }
  };

  /* =========================================================
     COMPLETE
     ========================================================= */

  /*
   * Everything that happens once the number is proved.
   *
   * One place, because the name step is optional and both ways through it end
   * here. A second `finish` at the bottom of the name step is how the two paths
   * drift: one of them stops claiming the referral, or stops telling the page
   * it can go ahead.
   */
  const finish = (accessToken, customer, referral) => {
    /* Persisted before anything else, so the page the callback is about to
       place an order for has a token that matches. */
    onAdoptSession?.({ accessToken, customer });

    /*
     * The code is spent either way — accepted or rejected — so it must not be
     * offered again on a later visit.
     */
    clearPendingReferralCode(slug);

    if (referral?.applied) {
      /*
       * The bonus is credited server-side before this response, so saying
       * "on the way" would be wrong — it is already spendable. Zero means the
       * store runs a referrer-only program, so there is nothing to announce.
       */
      toast.success(
        referral.bonusAmount > 0
          ? `Referral applied — ${inr(referral.bonusAmount)} added to your wallet`
          : "Referral applied",
      );
    } else if (referral?.message) {
      toast.error(referral.message);
    } else {
      toast.success(`Welcome${customer?.name ? `, ${customer.name}` : ""}!`);
    }

    /*
     * The page that asked for this carries on *before* the sheet closes.
     *
     * Not a detail: `onVerified` places the order or the booking, and it needs
     * the token in the same tick it is given one. Closing first would unmount
     * the very component holding that token a moment before it is spent, and
     * anything the caller reached through the sheet would already be gone.
     */
    request?.onVerified?.({ token: accessToken, customer });

    onOpenChange?.(false);
  };

  const verifyOtp = async () => {
    const cleanCode = code.replace(/\D/g, "");

    if (cleanCode.length < 4) {
      setError("Enter the 6-digit OTP");

      return;
    }

    setVerifying(true);
    setError(null);

    try {
      /*
       * A customer who arrived on a shared `?ref=` link may be checking out as
       * a guest before ever opening the account screen. Sending the stored
       * code here is what claims it; leaving it out would let the bonus
       * silently expire on their next visit.
       */
      const referralCode = readPendingReferralCode(slug);

      const res = await fetch("/api/customer/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          code: cleanCode,
          tenantSlug: slug,
          ...(referralCode ? { referralCode } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Invalid OTP");

      /*
       * `referral` is held alongside the token rather than announced here.
       *
       * A number with no account on file is asked for a name, which means the
       * first-time customer — the one most likely to have arrived on a `?ref=`
       * link — is the one who goes through a second step. Announcing the bonus
       * before asking for the name would have it vanish off the screen before
       * they finished, and a customer who reads nothing else would never learn
       * their wallet had just been credited.
       */
      setPending({
        accessToken: data.accessToken,
        customer: data.customer,
        referral: data.referral,
      });

      /*
       * The number is proved at this point, so asking for a name is safe. It
       * is still only asked when the account has none — a returning customer
       * already told the store what to call them, and re-typing it here is how
       * an order ends up filed under a spelling the account never had.
       */
      if (data.customer?.name) {
        finish(data.accessToken, data.customer, data.referral);
      } else {
        setStep("name");
      }
    } catch (verifyError) {
      setError(verifyError.message);
    } finally {
      setVerifying(false);
    }
  };

  const saveName = async () => {
    const cleanName = name.trim();

    if (!cleanName) {
      setError("Please enter your name");

      return;
    }

    if (!pending?.accessToken) {
      setError("Your session expired. Please verify again.");
      setStep("otp");
      setCode("");

      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pending.accessToken}`,
        },
        body: JSON.stringify({ name: cleanName }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Unable to save your name");

      /*
       * Whichever profile came back wins, because it is the server's: it also
       * carries anything else that moved while this sheet was open. Falling
       * back to the OTP response keeps the flow going if the profile read
       * fails, which is a display concern and not a reason to strand someone
       * who has already verified their number.
       *
       * The referral comes along from the pending session, so the announcement
       * survives the extra step — see where `pending` is set for why it is
       * held rather than shown.
       */
      finish(
        pending.accessToken,
        data.customer || { ...pending.customer, name: cleanName },
        pending.referral,
      );
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const busy = sending || verifying || saving;

  /*
   * Sending the code and typing it are different jobs, so the footer follows
   * the step rather than being one button whose label changes. On the name step
   * there is no code to send any more, and the button stops being a
   * verification control and becomes the thing that finishes the sign-in.
   */
  const footerAction =
    step === "name" ? saveName : step === "phone" ? sendOtp : verifyOtp;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-t-3xl p-0"
      >
        <div className="shrink-0 border-b bg-white px-4 pb-3 pt-3">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-neutral-300" />

          <div className="flex items-center gap-3 pr-8">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: primary,
                color: getReadableColor(primary),
              }}
            >
              {step === "name" ? (
                <UserRound className="h-5 w-5" />
              ) : step === "otp" ? (
                <ShieldQuestion className="h-5 w-5" />
              ) : (
                <Phone className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <SheetTitle className="text-base font-bold text-neutral-900">
                {step === "name"
                  ? "What's your name?"
                  : step === "otp"
                    ? "Verify your number"
                    : "Confirm your mobile number"}
              </SheetTitle>

              <SheetDescription className="text-xs text-muted-foreground">
                {step === "name"
                  ? "So the store knows who to expect."
                  : step === "otp"
                    ? `Enter the code sent to +91 ${phone}`
                    : request?.reason ||
                      "We use this to keep your orders and offers together."}
              </SheetDescription>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain bg-neutral-50 px-4 py-4">
          {step === "name" ? (
            <div className="space-y-2">
              <Label htmlFor="soft-login-name">Name</Label>

              <Input
                id="soft-login-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && saveName()}
                placeholder="Enter your name"
                autoComplete="name"
                autoFocus
              />
            </div>
          ) : (
            <div className="space-y-4">
              {step === "phone" ? (
                <div className="space-y-2">
                  <Label htmlFor="soft-login-phone">Mobile number</Label>

                  <div className="flex items-center gap-2">
                    <span className="rounded-lg border bg-white px-3 py-2.5 text-sm font-medium">
                      +91
                    </span>

                    <Input
                      id="soft-login-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phone}
                      onChange={(event) =>
                        setPhone(
                          event.target.value.replace(/\D/g, "").slice(0, 10),
                        )
                      }
                      onKeyDown={(event) => event.key === "Enter" && sendOtp()}
                      placeholder="9876543210"
                      autoComplete="tel"
                      className="py-2.5"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="soft-login-code">6-digit OTP</Label>

                  <Input
                    id="soft-login-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    onKeyDown={(event) => event.key === "Enter" && verifyOtp()}
                    placeholder="000000"
                    autoComplete="one-time-code"
                    autoFocus
                    className="py-2.5 text-center font-mono text-lg tracking-[0.3em]"
                  />

                  <button
                    type="button"
                    onClick={() => sendOtp()}
                    disabled={sending || verifying}
                    className="text-xs font-semibold text-neutral-600 underline-offset-2 hover:underline disabled:opacity-50"
                  >
                    {sending ? "Sending…" : "Resend code"}
                  </button>
                </div>
              )}

              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <p className="text-xs leading-5 text-muted-foreground">
                We&apos;ll remember this number so your orders, wallet and
                offers are all in one place next time.
              </p>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t bg-white px-4 py-3">
          <Button
            type="button"
            disabled={busy}
            onClick={footerAction}
            className="h-12 w-full text-base font-semibold"
            style={{
              background: primary,
              color: getReadableColor(primary),
            }}
          >
            {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}

            {step === "name"
              ? saving
                ? "Saving…"
                : "Continue"
              : step === "phone"
                ? sending
                  ? "Sending…"
                  : "Send OTP"
                : verifying
                  ? "Verifying…"
                  : "Verify & continue"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
