"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  UserRound,
  Phone,
  ShieldQuestion,
  Wallet,
  Package,
  ArrowLeft,
  LogOut,
  Pencil,
  Loader2,
  Crown,
  Plus,
  Users,
  BadgeCheck,
  CheckCircle2,
  XCircle,
  Gift,
  Copy,
  Share2,
  Receipt,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import OrderSuccessBanner from "@/components/slug/common/order-success-banner";
import {
  captureReferralCode,
  clearPendingReferralCode,
  clearStoredOrderSuccess,
  getStoredCustomer,
  readPendingReferralCode,
  readStoredOrderSuccess,
} from "@/lib/customer-session";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/*
 * Translucent version of a foreground colour, for the small controls that sit
 * on a brand-filled card. Expressed as an 8-digit hex rather than a
 * `bg-current/20` utility, because `current` carries no alpha channel for
 * Tailwind to modify. `color` here is always the 6-digit hex that
 * getReadableColor returns, so appending alpha is safe.
 */
const tintOver = (color, alpha) =>
  `${color}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;

/*
 * Account tabs. Declared at module level so the `?tab=` deep link below
 * can validate against the same source of truth as the tab strip.
 *
 * "Membership" and "Referrals" are the long labels, so the strip scrolls
 * horizontally on narrow screens rather than squeezing every label into one
 * row until they truncate to nothing.
 */
const ACCOUNT_TABS = [
  { key: "orders", label: "Orders", icon: Package },
  { key: "wallet", label: "Wallet", icon: Wallet },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "referrals", label: "Referrals", icon: Gift },
];

/*
 * Profile is a real tab — it owns a panel, the sign-out control and a
 * `?tab=profile` deep link — but it is not one of the ACCOUNT_TABS above.
 * It is reached from the avatar in the header instead, which keeps the tab
 * strip and the mobile bottom bar down to the four sections a customer
 * actually moves between while browsing their account.
 */
const PROFILE_TAB_KEY = "profile";

/* Everything `?tab=` will accept, including the header-only Profile tab. */
const VALID_TAB_KEYS = [...ACCOUNT_TABS.map((t) => t.key), PROFILE_TAB_KEY];

/* =========================================================
   SESSION

   The keys and the read/write helpers now live in
   `lib/customer-session`. They used to be declared here, which meant the
   cart, the booking flow and the tenant chrome each imported them from a
   page module to stay in step -- one rename away from the three of them
   quietly holding different sessions for the same customer.

   Re-exported so a page that has not been updated yet keeps working — the
   booking flow in particular — and because this screen is where a session is
   earned in the first place.
   ========================================================= */

export {
  getStoredCustomer,
  captureReferralCode,
  readPendingReferralCode,
  clearPendingReferralCode,
};

/* =========================================================
   LOGIN VIEW
========================================================= */

function LoginView({ slug, onLoggedIn }) {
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
  const [referral, setReferral] = useState(null);

  /* The code itself, editable by hand. Kept separate from `referral` so
     typing into the box can correct a captured code rather than only
     showing one. */
  const [referralInput, setReferralInput] = useState("");
  const [referralField, setReferralField] = useState(false);
  /* "checking" | "valid" | "invalid" | null — drives the hint under the box.
     Without this the field is a black box: a typo would only surface at OTP
     verification, after they had already typed a phone number and waited
     for an SMS. */
  const [referralCheck, setReferralCheck] = useState(null);
  const [invitedBy, setInvitedBy] = useState(null);

  useEffect(() => {
    const captured = captureReferralCode(slug);

    if (captured) {
      /* A link already carries the code, so show the field open and
         pre-filled rather than making them hunt for it. */
      setReferral(captured);
      setReferralInput(captured);
      setReferralField(true);
    }
  }, [slug]);

  /* Check the code against the store while they type. Debounced, and only
     once the field is long enough to plausibly be complete, so this does
     not fire a request per keystroke. */
  useEffect(() => {
    const code = referralInput.trim();

    if (code.length < 6) {
      setReferralCheck(null);
      setInvitedBy(null);

      return;
    }

    let cancelled = false;

    setReferralCheck("checking");

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/customer/referrals/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantSlug: slug, code }),
        });

        const data = await res.json().catch(() => ({}));

        if (cancelled) return;

        if (data.valid) {
          setReferralCheck("valid");
          setInvitedBy(data.invitedBy || null);
        } else {
          setReferralCheck("invalid");
          setInvitedBy(null);
        }
      } catch {
        /* A failed check must not block signup — the code is re-resolved
           server-side on verify anyway. Just stop showing a verdict. */
        if (!cancelled) setReferralCheck(null);
      }
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [referralInput, slug]);

  /* Whatever ends up in the box is what gets sent, whether it came from a
     link or was typed. Persist it so it survives the OTP step. */
  const commitReferralInput = () => {
    const clean = referralInput.trim().toUpperCase();

    if (!clean) {
      clearPendingReferralCode(slug);

      return;
    }

    try {
      localStorage.setItem(`indocia-referral-${slug}`, clean);
    } catch {
      /* storage disabled — the code still goes out in this request */
    }
  };

  const sendOtp = async () => {
    const clean = phone.replace(/\D/g, "");

    if (clean.length !== 10) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }

    setSending(true);

    try {
      /* Persist before the OTP round-trip so the typed code is still there
         when the user comes back to enter the OTP. */
      commitReferralInput();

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
      /* The server binds the code to the customer row — creating it if this
         is a first-time signup, or using the row guest checkout already made
         if it is not — and credits their bonus there. An
         already-referred customer is refused by the same one-per-account
         guard as everyone else, so re-logging in cannot claim a second one. */
      const referralCode = readPendingReferralCode(slug);

      const res = await fetch("/api/customer/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone.replace(/\D/g, ""),
          code,
          tenantSlug: slug,
          ...(referralCode ? { referralCode } : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Invalid OTP");

      adoptSession({
        accessToken: data.accessToken,
        customer: data.customer,
      });

      /* The code has been spent either way — accepted or rejected — so it
         must not be offered again on a later visit. */
      clearPendingReferralCode(slug);

      if (data.referral?.applied) {
        /* The bonus is credited server-side before this response, so saying
           "on the way" would be wrong — it is already spendable. Zero means
           the store runs a referrer-only program, so there is nothing to
           announce. */
        toast.success(
          data.referral.bonusAmount > 0
            ? `Referral applied — ${inr(data.referral.bonusAmount)} added to your wallet`
            : "Referral applied",
        );
      } else if (data.referral?.message) {
        toast.error(data.referral.message);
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
          : `Enter the code sent to +91 ${phone}`}
      </p>

      {referral && (
        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-xs font-semibold text-green-800">
          <Gift className="h-3.5 w-3.5 shrink-0" />
          Referral code <span className="font-mono">{referral}</span> applied
        </div>
      )}

      <div className="mt-6 space-y-4">
        {step === "phone" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="customer-phone">Phone number</Label>
              <div className="flex items-center gap-2">
                <span className="rounded-lg border bg-neutral-50 px-3 py-2 text-sm font-medium">
                  +91
                </span>
                <Input
                  id="customer-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) =>
                    setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  onKeyDown={(e) => e.key === "Enter" && sendOtp()}
                />
              </div>
            </div>

            {/* =====================================================
                REFERRAL CODE

                Most people arrive via the shared link, which pre-fills this.
                But a referral is usually forwarded as plain text — "use my
                code ABC123" on WhatsApp — and links get stripped, so the code
                has to be typeable by hand too. Without this the only way in
                was a link, and a forwarded code was a dead end.
            ===================================================== */}

            {referralField ? (
              <div className="space-y-2">
                <Label htmlFor="customer-referral">
                  Referral code
                  <span className="ml-1 font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>

                <Input
                  id="customer-referral"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="ABC123"
                  className="font-mono uppercase tracking-widest"
                  value={referralInput}
                  maxLength={32}
                  onChange={(e) =>
                    setReferralInput(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 32),
                    )
                  }
                />

                <p className="text-xs text-muted-foreground">
                  {referralCheck === "checking" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Checking that code…
                    </span>
                  ) : referralCheck === "valid" ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-500">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {invitedBy
                        ? `Invited by ${invitedBy}`
                        : "Referral code accepted"}
                    </span>
                  ) : referralCheck === "invalid" ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-destructive">
                      <XCircle className="h-3.5 w-3.5" />
                      That code isn&apos;t valid here — check it with your
                      friend
                    </span>
                  ) : referralInput ? (
                    "Keep typing…"
                  ) : (
                    "Got a code from a friend? Enter it here."
                  )}
                </p>

                {referralCheck === "valid" && (
                  <p className="text-xs text-muted-foreground">
                    Your wallet is credited as soon as you sign in, so you can
                    spend it on this order.
                  </p>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto w-full p-0 text-xs text-muted-foreground"
                  onClick={() => {
                    setReferralField(false);
                    setReferralInput("");
                    setReferralCheck(null);
                    setInvitedBy(null);
                  }}
                >
                  Remove code
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setReferralField(true)}
                className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
              >
                <Gift className="h-3.5 w-3.5" />
                Have a referral code?
              </button>
            )}

            <Button
              className="w-full border-0"
              style={{
                background: primary,
                color: getReadableColor(primary),
              }}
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
              className="w-full border-0"
              style={{
                background: primary,
                color: getReadableColor(primary),
              }}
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
              className="w-full"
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

/* =========================================================
   WALLET TAB
========================================================= */

const TX_ICONS = { credit: "＋", debit: "－" };

function WalletTab({ customer, slug }) {
  const { primary } = useTenantTheme();

  const onBrand = getReadableColor(primary);

  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [topups, setTopups] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showTopup, setShowTopup] = useState(false);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupNote, setTopupNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadWallet = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    try {
      const res = await fetch("/api/customer/wallet", {
        headers: { Authorization: `Bearer ${stored.token}` },
      });

      const data = await res.json();

      if (res.ok) {
        setWallet(data.wallet);
        setTransactions(data.transactions || []);
        setTopups(data.topupRequests || []);
      }
    } catch {
      /* keep prior state */
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const pendingRequest = topups.find((t) => t.status === "pending");

  const submitTopup = async () => {
    const amount = Number(topupAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    setSubmitting(true);

    try {
      const stored = getStoredCustomer(slug);

      const res = await fetch("/api/customer/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${stored.token}`,
        },
        body: JSON.stringify({
          amount,
          note: topupNote.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to submit");

      toast.success("Top-up request sent to the store");

      setShowTopup(false);
      setTopupAmount("");
      setTopupNote("");

      loadWallet();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const balance = wallet?.balance ?? customer.walletBalance ?? 0;

  return (
    <div className="space-y-3">
      {/* BALANCE CARD */}
      {/*
        Muted text inside the card uses opacity rather than a fixed white
        tint: the card's foreground comes from getReadableColor, so it can be
        dark on a light brand and a hardcoded text-white/80 would vanish.
      */}
      <Card
        className="border-0 p-5"
        style={{
          background: primary,
          color: onBrand,
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wide opacity-80">
              Wallet balance
            </div>
            <div className="mt-1 text-3xl font-bold">{inr(balance)}</div>
          </div>
          <Wallet className="h-10 w-10 opacity-70" />
        </div>

        <div className="mt-4 flex items-center gap-4 border-t border-current/20 pt-4 opacity-95">
          <div>
            <div className="text-xs opacity-80">Loyalty points</div>
            <div className="text-lg font-bold">{wallet?.points ?? 0}</div>
          </div>
          <div className="h-8 w-px bg-current opacity-20" />
          <div>
            <div className="text-xs opacity-80">Lifetime spend</div>
            <div className="text-lg font-bold">
              {inr(wallet?.lifetimeSpend ?? 0)}
            </div>
          </div>
        </div>
      </Card>

      {/* TOP-UP */}
      {pendingRequest ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          ⏳ Top-up request for {inr(pendingRequest.amount)} is awaiting the
          store&apos;s confirmation.
        </div>
      ) : showTopup ? (
        <Card className="space-y-3 p-4">
          <div className="space-y-2">
            <Label htmlFor="topup-amount">Top-up amount</Label>
            <Input
              id="topup-amount"
              type="number"
              min="1"
              placeholder="500"
              value={topupAmount}
              onChange={(e) => setTopupAmount(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="topup-note">Note (optional)</Label>
            <Input
              id="topup-note"
              placeholder="e.g. paid via UPI"
              value={topupNote}
              onChange={(e) => setTopupNote(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setShowTopup(false)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 border-0"
              style={{
                background: primary,
                color: onBrand,
              }}
              onClick={submitTopup}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Send request
            </Button>
          </div>
        </Card>
      ) : (
        <Button
          className="w-full border-0"
          style={{
            background: primary,
            color: onBrand,
          }}
          onClick={() => setShowTopup(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          Request wallet top-up
        </Button>
      )}

      {/* LEDGER */}
      <Card className="p-4">
        <div className="mb-2 text-sm font-bold">Recent activity</div>

        {!transactions.length ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No transactions yet.
          </p>
        ) : (
          <div className="divide-y">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    {tx.reason || (tx.type === "credit" ? "Credit" : "Debit")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {tx.createdAt
                      ? new Date(tx.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : ""}
                  </div>
                </div>
                <div
                  className={`shrink-0 text-sm font-bold ${
                    tx.type === "credit" ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {TX_ICONS[tx.type] || ""}
                  {inr(tx.amount)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        Balance can be used at checkout once the store tops up your wallet.
      </p>
    </div>
  );
}

/* =========================================================
   PROFILE TAB
========================================================= */

function ProfileTab({ customer, onSaved, onLogout, onBack, backLabel }) {
  /*
   * Saving a name has to go through the shared session too. Writing the key
   * here alone is what left the account header showing the old name until the
   * next page load, while this screen already showed the new one.
   */
  const { adoptSession } = useStorefrontSession();
  const { primary } = useTenantTheme();

  const [name, setName] = useState(customer.name || "");
  const [email, setEmail] = useState(customer.email || "");
  const [saving, setSaving] = useState(false);

  /*
   * Signing out drops the session token from localStorage, which cannot be
   * undone and drops the customer back to the login view. On a phone the
   * button sits within thumb reach of the new bottom bar, so a single stray
   * tap should not do it -- first tap arms, second tap within the window
   * commits, and the timer disarms on its own.
   */
  const [confirmingLogout, setConfirmingLogout] = useState(false);

  useEffect(() => {
    if (!confirmingLogout) return undefined;

    const timer = setTimeout(() => setConfirmingLogout(false), 4000);

    return () => clearTimeout(timer);
  }, [confirmingLogout]);

  const handleLogout = () => {
    if (!confirmingLogout) {
      setConfirmingLogout(true);
      return;
    }

    onLogout();
  };

  const save = async () => {
    setSaving(true);

    try {
      const { token } = getStoredCustomer(customer._slug);

      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: name.trim(), email: email.trim() }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to save");

      adoptSession({ accessToken: token, customer: data.customer });

      toast.success("Profile saved");
      onSaved(data.customer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/*
        Profile has no button in the tab strip or the bottom bar any more, so
        it needs its own way out. The header avatar also toggles back, but
        relying on that alone would leave the view looking like a dead end.
      */}
      <button
        type="button"
        onClick={onBack}
        className="mb-3 flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {backLabel || "account"}
      </button>

      <Card className="space-y-4 p-5">
        <div className="space-y-2">
          <Label htmlFor="profile-name">Name</Label>
          <Input
            id="profile-name"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-email">Email (optional)</Label>
          <Input
            id="profile-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Phone</Label>
          <div className="flex items-center gap-2 rounded-lg border bg-neutral-50 px-3 py-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" />
            +91 {customer.phone}
          </div>
        </div>

        <Button
          className="w-full border-0"
          style={{
            background: primary,
            color: getReadableColor(primary),
          }}
          onClick={save}
          disabled={saving}
        >
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Pencil className="mr-2 h-4 w-4" />
          )}
          Save changes
        </Button>

        {/* Sign out lives here rather than in the sticky header so every
          destructive account action sits in one place. */}
        <div className="border-t pt-4">
          <Button
            variant="outline"
            className={`w-full ${confirmingLogout ? "border-red-300 text-red-700" : ""}`}
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            {confirmingLogout ? "Tap again to sign out" : "Sign out"}
          </Button>

          {confirmingLogout && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              This clears your saved details on this device.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

/* =========================================================
   ORDERS TAB
========================================================= */

const STATUS_STYLES = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-purple-100 text-purple-800",
  completed: "bg-green-100 text-green-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

function OrdersTab({ slug }) {
  const [orders, setOrders] = useState(null);

  /*
   * Set when the request itself failed, as opposed to returning no rows.
   *
   * These two used to be the same state: any response without an `orders`
   * key — including a 500 — fell through to `setOrders([])` and rendered
   * "No orders yet." A broken history endpoint therefore looked exactly
   * like a customer who has never ordered, which is how a malformed SQL
   * join went unnoticed while orders were plainly visible to the store.
   */
  const [loadError, setLoadError] = useState(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    let cancelled = false;

    setOrders(null);

    setLoadError(null);

    fetch("/api/customer/orders?limit=50", {
      headers: { Authorization: `Bearer ${stored.token}` },
    })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));

        if (cancelled) return;

        if (!r.ok) {
          setLoadError(data.error || "Could not load your orders");

          return;
        }

        setOrders(Array.isArray(data.orders) ? data.orders : []);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Could not reach the store. Check your connection.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, attempt]);

  if (loadError) {
    return (
      <Card className="p-8 text-center">
        <XCircle className="mx-auto h-10 w-10 text-destructive/50" />
        <p className="mt-3 text-sm font-medium">{loadError}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This is not the same as having no orders — please try again.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="mt-4"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Try again
        </Button>
      </Card>
    );
  }

  if (orders === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!orders.length) {
    return (
      <Card className="p-8 text-center">
        <Package className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">No orders yet.</p>
        <Link href={getTenantUrl(slug, "/")}>
          <Button size="sm" variant="outline" className="mt-4">
            Start shopping
          </Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => {
        const itemCount = (order.items || []).reduce(
          (sum, item) => sum + Number(item.qty || 0),
          0,
        );

        return (
          <Card key={order.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold">
                  #{String(order.id).slice(0, 8).toUpperCase()}
                </div>

                <div className="mt-0.5 text-xs text-muted-foreground">
                  {(order.items || [])
                    .slice(0, 3)
                    .map((item) => `${item.qty} × ${item.name}`)
                    .join(", ")}
                  {(order.items || []).length > 3
                    ? ` +${order.items.length - 3} more`
                    : ""}
                </div>

                <div className="mt-1 text-xs text-muted-foreground">
                  {order.createdAt
                    ? new Date(order.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : ""}
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="text-sm font-bold">{inr(order.total)}</div>

                {(Number(order.membershipDiscount || 0) > 0 ||
                  Number(order.walletApplied || 0) > 0 ||
                  Number(order.discount || 0) > 0 ||
                  order.membershipApplied === false) && (
                  <div className="mt-1 space-y-0.5 text-[10px] leading-none text-muted-foreground">
                    {Number(order.membershipDiscount || 0) > 0 && (
                      <div>
                        Membership −{inr(order.membershipDiscount)}
                        {(order.membershipItems || []).length > 0
                          ? ` (${order.membershipItems.length} item${order.membershipItems.length !== 1 ? "s" : ""})`
                          : ""}
                      </div>
                    )}
                    {Number(order.membershipDiscount || 0) <= 0 &&
                      order.membershipApplied === false && (
                        <div>Membership not applied</div>
                      )}
                    {Number(order.walletApplied || 0) > 0 && (
                      <div>Wallet {inr(order.walletApplied)}</div>
                    )}
                    {Number(order.discount || 0) > 0 && (
                      <div>Points −{inr(order.discount)}</div>
                    )}
                  </div>
                )}

                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    STATUS_STYLES[order.status] ||
                    "bg-neutral-100 text-neutral-700"
                  }`}
                >
                  {order.status || "pending"}
                </span>

                <div className="mt-1 text-[10px] text-muted-foreground capitalize">
                  {order.mode || "order"} · {itemCount} item
                  {itemCount !== 1 ? "s" : ""}
                </div>
              </div>
            </div>

            {/*
             * The invoice for this order, once one exists.
             *
             * Issued automatically the moment the order is completed, so this
             * is the row a customer comes back to when they want a receipt —
             * and there was nowhere to get one. The page itself has always
             * existed at /t/[slug]/invoice/[id] and already authorizes the
             * logged-in owner, but nothing in the account ever linked to it,
             * so the only way to read an invoice was for the business to send
             * the WhatsApp link.
             *
             * No `key` in the URL. The invoice route accepts the share key
             * because a business needs to reach someone with no account at
             * all; a customer standing in their own account already holds a
             * token that proves ownership, which is the stronger of the two
             * paths and does not put a shareable secret in a page URL.
             *
             * Voided invoices are deliberately not linked. A cancelled order
             * keeps its invoice row for the business's audit trail, but
             * handing the customer a document stamped CANCELLED reads as a
             * charge they still owe.
             */}
            {order.invoiceId && order.invoiceStatus === "issued" && (
              <Link
                href={getTenantUrl(slug, `/invoice/${order.invoiceId}`)}
                className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-primary hover:underline"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {order.invoiceNumber || "Invoice"}
                  </span>
                </span>

                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/* =========================================================
/* =========================================================
   MEMBERSHIP TAB

   The member's own plan, and — for a shared run — who else is
   in the pot and what everyone has redeemed. A cohort member
   shows their name, or their number when the counter enrolled
   them without one; the API sends nothing else.
   ========================================================= */

const formatDate = (value) => {
  if (!value) return "—";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

/*
 * How a cohort member is identified in the shared list. The API only
 * sends a number for a member the counter enrolled without a name, so
 * the fallback is reached for those rows alone.
 */
const memberLabel = (name, phone) => {
  if (name) return name;

  if (phone) return `+91 ${phone}`;

  return "Member";
};

function MembershipTab({ slug }) {
  const { primary } = useTenantTheme();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      setLoading(false);

      return;
    }

    try {
      const res = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        { headers: { Authorization: `Bearer ${stored.token}` } },
      );

      const result = await res.json();

      if (res.ok) setData(result);
    } catch {
      /* keep prior state */
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data?.enabled) {
    return (
      <Card className="p-8 text-center">
        <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t offer memberships.
        </p>
      </Card>
    );
  }

  const mine = data.myMembership;

  if (!mine) {
    return (
      <Card className="p-8 text-center">
        <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          You&apos;re not a member yet.
        </p>

        <Link href={getTenantUrl(slug, "/membership")}>
          <Button
            size="sm"
            className="mt-4 border-0"
            style={{
              background: primary,
              color: getReadableColor(primary),
            }}
          >
            Browse plans
          </Button>
        </Link>
      </Card>
    );
  }

  const shared = mine.sharedRun;

  return (
    <div className="space-y-4">
      {/* PLAN CARD */}

      <Card className="border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

          <div className="min-w-0 flex-1">
            <p className="font-bold text-amber-900">{mine.planName} member</p>

            <p className="text-xs text-amber-700">
              {mine.discountPercent}% off
              {mine.applicableNames?.length
                ? " eligible items"
                : " every order & booking"}{" "}
              · valid till {formatDate(mine.expiresAt)}
            </p>

            {shared?.groupName ? (
              <p className="mt-1 text-xs font-semibold text-amber-800">
                Shared · {shared.groupName}
              </p>
            ) : null}
          </div>
        </div>

        {mine.usesRemaining !== null && (
          <p className="mt-3 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">
            {mine.usesRemaining} use{mine.usesRemaining === 1 ? "" : "s"}{" "}
            remaining
          </p>
        )}

        {Array.isArray(mine.benefits) && mine.benefits.length > 0 ? (
          <ul className="mt-3 space-y-1">
            {mine.benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-1.5 text-xs text-amber-900"
              >
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                {benefit}
              </li>
            ))}
          </ul>
        ) : null}

        {Array.isArray(mine.applicableNames) &&
        mine.applicableNames.length > 0 ? (
          <p className="mt-2 text-[11px] leading-relaxed text-amber-700">
            Covers: {mine.applicableNames.join(", ")}
          </p>
        ) : null}

        {mine.isShared ? (
          <Link
            href={getTenantUrl(slug, "/membership")}
            className="mt-3 inline-block text-xs font-bold text-amber-900 underline underline-offset-2"
          >
            Top up your share
          </Link>
        ) : null}
      </Card>

      {/* SHARED RUN — pool, members, activity */}

      {shared ? (
        <>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Users className="h-4 w-4" />
              Shared pool
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              {shared.memberCount} member
              {shared.memberCount === 1 ? "" : "s"} contributing to one balance.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Pooled
                </p>
                <p className="mt-0.5 text-sm font-bold">
                  {inr(shared.pool.contributed)}
                </p>
              </div>

              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Used
                </p>
                <p className="mt-0.5 text-sm font-bold text-green-700">
                  {inr(shared.pool.used)}
                </p>
              </div>

              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Left
                </p>
                <p className="mt-0.5 text-sm font-bold text-amber-700">
                  {inr(shared.pool.remaining)}
                </p>
              </div>
            </div>

            {shared.pool.remaining <= 0 ? (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                The shared balance is used up. Top up to keep the discount
                going.
              </p>
            ) : null}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-bold">Members</h2>

            <div className="mt-3 divide-y rounded-xl border">
              {shared.members.map((member) => (
                <div key={member.customerId} className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-medium">
                      {memberLabel(member.name, member.phone)}
                      {member.isSelf ? (
                        <span className="ml-1.5 text-[10px] font-bold uppercase text-muted-foreground">
                          You
                        </span>
                      ) : null}
                    </p>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        member.status === "active"
                          ? "bg-green-100 text-green-700"
                          : "bg-neutral-100 text-neutral-600"
                      }`}
                    >
                      {member.status}
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    contributed {inr(member.contributed)} · used{" "}
                    {inr(member.used)} · {inr(member.remaining)} left
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-bold">Recent activity</h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Every benefit redeemed from the shared balance.
            </p>

            {!shared.activity.length ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Nothing redeemed yet.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {shared.activity.map((entry) => (
                  <div key={entry.id} className="rounded-xl bg-neutral-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium">
                        {memberLabel(entry.customerName, entry.customerPhone)}
                        {entry.isSelf ? (
                          <span className="ml-1.5 text-[10px] font-bold uppercase text-muted-foreground">
                            You
                          </span>
                        ) : null}
                      </p>

                      <span className="shrink-0 text-sm font-bold text-green-700">
                        −{inr(entry.discountAmount)}
                      </span>
                    </div>

                    {entry.items.length ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {entry.items
                          .map(
                            (item) =>
                              `${item.name}${
                                item.qty > 1 ? ` ×${item.qty}` : ""
                              }`,
                          )
                          .join(", ")}
                      </p>
                    ) : null}

                    <p className="mt-1 text-[10px] uppercase text-muted-foreground/70">
                      {entry.type} · {formatDate(entry.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : (
        /* Solo member — their own contribution ledger. */

        <Card className="p-5">
          <h2 className="text-sm font-bold">Your balance</h2>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Paid
              </p>
              <p className="mt-0.5 text-sm font-bold">
                {inr(mine.contributed)}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Saved
              </p>
              <p className="mt-0.5 text-sm font-bold text-green-700">
                {inr(mine.used)}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Left
              </p>
              <p className="mt-0.5 text-sm font-bold text-amber-700">
                {inr(mine.remaining)}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

/* =========================================================
   ACCOUNT PAGE
========================================================= */

/* =========================================================
   REFERRALS TAB

   The customer's own share code, the friends they have brought in, and
   the wallet credit those referrals have actually paid. Only shows when
   the store runs a referral program — the API sends isActive: false
   otherwise, so the tab renders nothing rather than an empty shell.
   ========================================================= */

const REFERRAL_STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800",
  qualified: "bg-blue-100 text-blue-800",
  credited: "bg-green-100 text-green-800",
  expired: "bg-neutral-100 text-neutral-600",
  rejected: "bg-red-100 text-red-700",
};

const REFERRAL_STATUS_LABELS = {
  pending: "Joined — waiting for their first order",
  qualified: "Order completed — reward on the way",
  credited: "Reward credited",
  expired: "Expired before their first order",
  rejected: "Not eligible",
};

function ReferralsTab({ slug }) {
  const { primary } = useTenantTheme();

  const onBrand = getReadableColor(primary);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  /* Guards a double-tap on Share. Two taps would mint the code twice and
     open two share sheets. */
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      setLoading(false);

      return;
    }

    try {
      const res = await fetch("/api/customer/referrals", {
        headers: { Authorization: `Bearer ${stored.token}` },
      });

      const result = await res.json();

      setData(res.ok ? result : { isActive: false });
    } catch {
      setData({ isActive: false });
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data?.isActive) {
    return (
      <Card className="p-8 text-center">
        <Gift className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t run a referral program.
        </p>
      </Card>
    );
  }

  /*
   * The message comes from the server rather than being assembled here.
   * There used to be two copies of this sentence — one in the client and one
   * behind /api/customer/referrals/share — which drift apart the moment either
   * is edited. Asking the endpoint also mints the code on demand, so this
   * works for a customer who has never shared before.
   */
  const share = async () => {
    setSharing(true);

    try {
      const res = await fetch("/api/customer/referrals/share", {
        method: "POST",
        headers: { Authorization: `Bearer ${getStoredCustomer(slug)?.token}` },
      });

      if (!res.ok) throw new Error("Could not build your referral link");

      const { code, message } = await res.json();

      /* Prefer the native sheet so the customer can pick WhatsApp directly,
         which is where these links actually travel in this market. */
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          /* `message` already ends with the link, so it must not also be
             passed as `url` — the sheet would render it twice. */
          await navigator.share({ title: "Referral", text: message });

          return;
        } catch (error) {
          /* A dismissed share sheet is not a failure worth reporting. */
          if (error?.name === "AbortError") return;
        }
      }

      try {
        await navigator.clipboard.writeText(message);

        toast.success("Referral copied to clipboard");
      } catch {
        toast.error("Could not copy — your code is " + code);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSharing(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(data.code);
      toast.success("Code copied");
    } catch {
      toast.error("Could not copy the code");
    }
  };

  const referrals = data.referrals || [];
  const stats = data.stats || {};

  return (
    <div className="space-y-4">
      {/* THE CODE THAT BROUGHT THIS CUSTOMER IN */}
      {data.referredBy && (
        <Card className="border-green-200 bg-green-50 p-4">
          <div className="flex items-start gap-3">
            <Gift className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />

            <div className="min-w-0">
              <p className="text-sm font-semibold text-green-900">
                {data.referredBy.referrerCredited
                  ? `${data.referredBy.firstName} referred you`
                  : "You were referred by " + data.referredBy.firstName}
              </p>

              {/* The bonus is credited the moment the code binds, so the
                  honest thing to say is "in your wallet" — not "will be
                  credited after your first order". It stops being there if
                  an order is cancelled, and it drops as it is spent, so the
                  amount shown is what is genuinely left rather than the
                  original reward. */}
              {data.referredBy.rewardAmount > 0 &&
                (data.referredBy.bonusAvailable > 0 ? (
                  <p className="mt-1 text-xs text-green-800">
                    {inr(data.referredBy.bonusAvailable)} is in your wallet
                    {data.referredBy.bonusApplied > 0
                      ? ` — ${inr(data.referredBy.bonusApplied)} of your ${inr(
                          data.referredBy.rewardAmount,
                        )} bonus has been used.`
                      : " — use it on your next order."}
                  </p>
                ) : data.referredBy.bonusHeld ? (
                  /* Credited, not reversed, and none of it left: spent. */
                  <p className="mt-1 text-xs text-green-800">
                    Your {inr(data.referredBy.rewardAmount)} bonus has been
                    used. Thanks for ordering with us.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-amber-800">
                    Your {inr(data.referredBy.rewardAmount)} bonus was reversed
                    when an order was cancelled. It comes back if you complete
                    an order.
                  </p>
                ))}

              {!data.referredBy.referrerCredited &&
                data.referredBy.bonusHeld && (
                  <p className="mt-1 text-xs text-green-800">
                    {data.referredBy.firstName} gets{" "}
                    {inr(data.referredBy.referrerRewardAmount)} once you
                    complete your first order.
                  </p>
                )}
            </div>
          </div>
        </Card>
      )}

      {/* SHARE CARD */}
      <Card
        className="border-0 p-5"
        style={{
          background: primary,
          color: onBrand,
        }}
      >
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide opacity-80">
          <Gift className="h-4 w-4" />
          Your referral code
        </div>

        <div className="mt-2 flex items-center gap-3">
          <span className="font-mono text-3xl font-bold tracking-[0.2em]">
            {data.code || "—"}
          </span>

          {data.code && (
            <button
              type="button"
              onClick={copyCode}
              aria-label="Copy referral code"
              className="rounded-lg p-2 transition"
              style={{ background: tintOver(onBrand, 0.2) }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = tintOver(onBrand, 0.3);
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = tintOver(onBrand, 0.2);
              }}
            >
              <Copy className="h-4 w-4" />
            </button>
          )}
        </div>

        {data.program?.referrerRewardAmount > 0 && (
          <p className="mt-3 text-sm opacity-90">
            You earn{" "}
            <span className="font-bold">
              {inr(data.program.referrerRewardAmount)}
            </span>{" "}
            in wallet credit every time a friend you referred completes their
            first order.
          </p>
        )}

        {data.program?.referredRewardAmount > 0 && (
          <p className="mt-1 text-xs opacity-80">
            They get {inr(data.program.referredRewardAmount)} in their wallet
            straight away.
          </p>
        )}

        {data.code && (
          <Button
            variant="secondary"
            className="mt-4 w-full bg-white text-orange-600 hover:bg-white/90"
            onClick={share}
            disabled={sharing}
          >
            {sharing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Share2 className="mr-2 h-4 w-4" />
            )}
            {sharing ? "Preparing…" : "Share your code"}
          </Button>
        )}
      </Card>

      {/* STATS */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Friends</p>
          <p className="mt-0.5 text-xl font-bold">{stats.total || 0}</p>
        </div>

        <div className="rounded-xl border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">
            Rewarded
          </p>
          <p className="mt-0.5 text-xl font-bold text-green-600">
            {stats.credited || 0}
          </p>
        </div>

        <div className="rounded-xl border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Earned</p>
          <p className="mt-0.5 text-xl font-bold">{inr(stats.earned || 0)}</p>
        </div>
      </div>

      {/* REFERRAL LIST */}
      {referrals.length === 0 ? (
        <Card className="p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">
            No referrals yet — share your code to get started.
          </p>
        </Card>
      ) : (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Your referrals</h2>

          <div className="divide-y">
            {referrals.map((referral) => (
              <div key={referral.id} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {referral.referredName || "New customer"}
                    </p>

                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        REFERRAL_STATUS_STYLES[referral.status] ||
                        "bg-neutral-100 text-neutral-600"
                      }`}
                    >
                      {REFERRAL_STATUS_LABELS[referral.status] ||
                        referral.status}
                    </span>
                  </div>

                  <div className="shrink-0 text-right text-xs">
                    {referral.referrerCreditedAt ? (
                      <>
                        <p className="text-sm font-bold text-green-600">
                          +{inr(referral.referrerRewardAmount)}
                        </p>
                        <p className="text-muted-foreground">to your wallet</p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">
                        {inr(referral.referrerRewardAmount)} pending
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {data.program?.minOrderValue > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          Your friend&apos;s first order must be at least{" "}
          {inr(data.program.minOrderValue)} for the reward to apply.
        </p>
      )}
    </div>
  );
}

export default function CustomerAccountPage() {
  const { slug } = useParams();

  const { primary, tint } = useTenantTheme();

  /*
   * The session is owned by the tenant layout, which is also what the avatar in
   * the corner reads. Signing in, signing out and refreshing the profile all go
   * through it so the header here and the chrome there cannot drift apart.
   */
  const { adoptSession, signOut } = useStorefrontSession();

  const [bootstrapped, setBootstrapped] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [tab, setTab] = useState("orders");

  /*
   * The confirmation for an order or booking placed in this browser, read once
   * on arrival.
   *
   * Null in the common case — the customer is not arriving straight from a
   * checkout — so the whole thing is a single storage read on mount rather
   * than anything that has to be kept in step. It is dropped from storage the
   * moment it is dismissed, because the order itself is on the server and
   * this only says it has not been acknowledged yet.
   */
  const [successPayload, setSuccessPayload] = useState(null);

  /*
   * Profile has no button in the tab strip, so opening it from the header
   * has to remember where the customer came from -- otherwise leaving the
   * profile view would dump them back on Orders no matter which of the four
   * tabs they had actually been reading.
   */
  const [returnTab, setReturnTab] = useState("orders");

  useEffect(() => {
    const stored = getStoredCustomer(slug);

    setCustomer(stored?.customer || null);

    setSuccessPayload(readStoredOrderSuccess(slug));

    setBootstrapped(true);
  }, [slug]);

  /*
   * Honour ?tab= so the membership page's "View members" link lands on
   * the Membership tab instead of the default Orders list. Read from
   * window.location rather than useSearchParams to keep the page out of
   * the static-rendering bailout that hook requires.
   *
   * A freshly placed order outranks a deep link, though. Someone arriving here
   * from checkout wants to see what they just did, and the confirmation is only
   * on the Orders tab — honouring `?tab=wallet` over it would hide the very
   * message they came for.
   */
  useEffect(() => {
    if (!bootstrapped) return;

    if (successPayload) {
      setTab("orders");
      setReturnTab("orders");

      return;
    }

    const requested = new URLSearchParams(window.location.search).get("tab");

    if (requested && VALID_TAB_KEYS.includes(requested)) {
      setTab(requested);
    }
  }, [bootstrapped, successPayload]);

  /*
   * Refresh profile (wallet / points may have changed since last visit).
   */
  const refreshProfile = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    try {
      const res = await fetch("/api/customer/me", {
        headers: { Authorization: `Bearer ${stored.token}` },
      });

      if (!res.ok) return;

      const data = await res.json();

      if (data.customer) {
        /*
         * Written through the shared session, not straight to storage. This
         * refresh is where the wallet and points figures get corrected after
         * an order, and the avatar in the corner is drawn from the same copy
         * — two writers to one key is how those two start disagreeing.
         */
        adoptSession({ accessToken: stored.token, customer: data.customer });

        setCustomer({ ...data.customer, _slug: slug });
      }
    } catch {
      /* offline — keep cached copy */
    }
  }, [slug, adoptSession]);

  useEffect(() => {
    if (customer) {
      refreshProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  const logout = () => {
    /* Drops the stored keys and the provider's copy in one move, so the avatar
       does not stay filled in for the rest of this visit. */
    signOut();

    setCustomer(null);

    toast.success("Logged out");
  };

  /* Moving between the four browsable tabs also records where to go back to. */
  const goToTab = (key) => {
    setReturnTab(key);
    setTab(key);
  };

  /*
   * The header avatar doubles as the Profile entry point and its way back
   * out: tapping it while already in the profile view returns to the last
   * browsable tab.
   */
  const toggleProfile = () => {
    if (tab === PROFILE_TAB_KEY) {
      setTab(returnTab);
      return;
    }

    setReturnTab(tab);
    setTab(PROFILE_TAB_KEY);
  };

  if (!bootstrapped) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        style={{ background: tint }}
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  const activeCustomer = customer ? { ...customer, _slug: slug } : null;

  /*
   * First letter of the customer's name for the header avatar. Customers
   * have no photo to show, and the name is optional until they fill in their
   * profile -- hence the icon fallback.
   */
  const initial = (activeCustomer?.name || "").trim().charAt(0).toUpperCase();

  const profileActive = tab === PROFILE_TAB_KEY;

  /*
   * Active state for the header avatar is drawn with box-shadow rather than
   * a `ring-2` utility plus --tw-ring-* overrides: the brand colour is only
   * known at runtime, and spelling the ring out keeps it independent of how
   * Tailwind happens to define those custom properties.
   */
  /*
   * The avatar always fills with the brand colour and always takes its
   * foreground from getReadableColor, in both states -- a pale brand on a
   * pale tint left the letter invisible. The active Profile view is signalled
   * by the ring alone, so the fill never has to change.
   *
   * The ring is drawn with box-shadow rather than a `ring-2` utility plus
   * --tw-ring-* overrides: the brand colour is only known at runtime, and
   * spelling the shadow out keeps it independent of how Tailwind happens to
   * define those custom properties.
   */
  const avatarStyle = {
    background: primary,
    color: getReadableColor(primary),
    ...(profileActive
      ? { boxShadow: `0 0 0 2px #ffffff, 0 0 0 4px ${primary}` }
      : {}),
  };

  return (
    <main className="min-h-screen pb-28 md:pb-10" style={{ background: tint }}>
      {/* HEADER */}
      {/*
        Fixed identity bar: the same back link, name and avatar on every
        tab. Only the panel below changes, so the customer's name and the
        way into their profile never scroll away or move between tabs.
      */}
      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-md items-center gap-3 px-4 py-2">
          <Link
            href={getTenantUrl(slug, "")}
            aria-label="Back to store"
            className="shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          {customer ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">
                  {activeCustomer.name || "Your account"}
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate">+91 {activeCustomer.phone}</span>

                  {activeCustomer.tierName ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      <Crown className="h-3 w-3" />
                      {activeCustomer.tierName}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Customers have no uploaded photo -- the customers table has
                  no image column -- so the avatar is the first letter of
                  their name, falling back to the generic icon. */}
              <button
                type="button"
                onClick={toggleProfile}
                aria-label={
                  profileActive ? "Back to account" : "Profile and settings"
                }
                aria-current={profileActive ? "page" : undefined}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition hover:opacity-90"
                style={avatarStyle}
              >
                {initial ? (
                  initial
                ) : (
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 truncate text-sm font-bold">
              Sign in
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-md px-4 py-6">
        {!customer ? (
          <LoginView
            slug={slug}
            onLoggedIn={(c) => setCustomer({ ...c, _slug: slug })}
          />
        ) : (
          <>
            {/* CONFIRMATION */}
            {/*
              Only ever shown to a signed-in customer, because only a signed-in
              customer can reach this page with something to confirm — a guest
              is verified at the submit button before an order is created, so by
              the time they land here they have an account and the order is
              already attached to it.
            */}
            {successPayload && tab === "orders" && (
              <OrderSuccessBanner
                payload={successPayload}
                primary={primary}
                onDismiss={() => {
                  clearStoredOrderSuccess(slug);

                  setSuccessPayload(null);
                }}
                onViewOrders={() => {
                  /*
                   * The Orders list is already mounted underneath this. Nudging
                   * it into view is what makes the banner worth having: it is
                   * the one place a customer can see the order sitting in the
                   * history the banner is announcing.
                   */
                  document
                    .getElementById("account-orders-panel")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              />
            )}

            {/* TABS */}
            {/*
              Desktop keeps the original scrolling pill strip -- "Membership"
              and "Referrals" are long enough that they would otherwise
              truncate on a narrow window.

              Phones get the same four entries as a fixed bottom bar instead,
              which is where a thumb expects tab navigation to live. The two
              are separated by CSS rather than a width check in JS: a
              matchMedia-driven render would paint the strip first and then
              swap after hydration, flashing the wrong navigation. Only the
              four buttons are duplicated; the panels below are shared.
            */}
            <div className="mb-4 hidden gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm md:flex">
              {ACCOUNT_TABS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => goToTab(key)}
                  aria-current={tab === key ? "page" : undefined}
                  className={`flex shrink-0 items-center justify-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    tab === key
                      ? ""
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  style={
                    tab === key
                      ? {
                          background: primary,
                          color: getReadableColor(primary),
                        }
                      : undefined
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/*
              A scroll anchor for the confirmation banner above. It is a
              wrapper rather than an id inside `OrdersTab` because that
              component returns four different shapes — loading, error, empty
              and list — and all four are the panel the banner is pointing at.
            */}
            <div id="account-orders-panel" className="scroll-mt-20">
              {tab === "orders" && <OrdersTab slug={slug} />}
            </div>

            {tab === "wallet" && (
              <WalletTab customer={activeCustomer} slug={slug} />
            )}
            {tab === "membership" && <MembershipTab slug={slug} />}
            {tab === "referrals" && <ReferralsTab slug={slug} />}
            {tab === PROFILE_TAB_KEY && (
              <ProfileTab
                customer={activeCustomer}
                onSaved={setCustomer}
                onLogout={logout}
                onBack={toggleProfile}
                backLabel={ACCOUNT_TABS.find((t) => t.key === returnTab)?.label}
              />
            )}
          </>
        )}
      </div>

      {/* MOBILE BOTTOM BAR */}
      {customer && (
        <nav
          aria-label="Account sections"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          <div className="grid grid-cols-4">
            {ACCOUNT_TABS.map(({ key, label, icon: Icon }) => {
              const isActive = tab === key;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => goToTab(key)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 py-2 text-[10px] font-semibold transition ${
                    isActive ? "" : "text-muted-foreground"
                  }`}
                  /*
                    Active fills with the brand colour and takes its
                    foreground from getReadableColor. Tinting the label with
                    raw `primary` instead left it invisible on the white bar
                    whenever a store picked a pale brand colour.
                  */
                  style={
                    isActive
                      ? {
                          background: primary,
                          color: getReadableColor(primary),
                          borderRadius: "0.75rem",
                          margin: "0.25rem",
                          padding: "0.5rem 0",
                        }
                      : undefined
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </main>
  );
}
