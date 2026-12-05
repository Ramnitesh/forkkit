"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  MapPin,
  Trash2,
  Star,
  StarOff,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { newAddressId, normalizeAddresses } from "@/lib/addresses";
import { getTenantUrl } from "@/lib/navigation";
import { withInvoiceReturnTo } from "@/lib/invoice-share";
import { getReadableColor } from "@/lib/utils";
import { getOrderStatusLabel } from "@/lib/order-status";
import {
  getStatusLabel,
  kindForMode,
  resolveOrderStatusSettings,
} from "@/lib/order-status-config";
import {
  canPayOnline,
  getOrderAmountDue,
  getUpiPaymentForOrder,
} from "@/lib/payment-settings";
import { normalizePhone } from "@/lib/phone";
import {
  formatStaySummary,
  hasStayDetails,
  stayDetailsFromOrder,
} from "@/lib/stay-details";
import UpiPayButton from "@/components/payment/upi-pay-button";
import OnlinePayButton from "@/components/payment/online-pay-button";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { isServiceTemplate } from "@/lib/product-types";
import { formatOrderItemOptions } from "@/lib/product-options";
import { resolveProductMessage } from "@/lib/product-message";
import {
  captureCouponCode,
  clearPendingCouponCode,
  getStoredCustomer,
  readPendingCouponCode,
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
 * "Membership" and "Coupons" are the long labels, so the strip scrolls
 * horizontally on narrow screens rather than squeezing every label into one
 * row until they truncate to nothing.
 */
const PROFILE_TAB_KEY = "profile";

/*
 * The account's own sections. Declared at module level so the `?tab=` deep
 * link, the segmented control and the More sheet's shortcuts all validate
 * against one source of truth.
 *
 * Profile is a first-class entry now that the account screen no longer has a
 * header avatar of its own: the top-right profile badge belongs to the global
 * storefront chrome, so the sign-out control and the editable fields need a
 * visible home in the strip instead.
 */
const ACCOUNT_TABS = [
  { key: "orders", label: "Orders", icon: Package },
  { key: "wallet", label: "Wallet", icon: Wallet },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "coupons", label: "Refer & Earn", icon: Gift },
  { key: "addresses", label: "Manage Address", icon: MapPin },
  { key: PROFILE_TAB_KEY, label: "Profile", icon: UserRound },
];

/* Everything `?tab=` will accept. */
const VALID_TAB_KEYS = ACCOUNT_TABS.map((t) => t.key);

/*
 * The menu list, with its first entry relabelled for booking businesses.
 *
 * Orders and bookings are the same `/api/customer/orders` data - the order row
 * carries a `mode` - so a salon/spa reads "Bookings" where a shop reads
 * "Orders". Keeping the key `orders` means the `?tab=` deep link, the API and
 * the extracted sections never change; only the label does.
 */
export function getAccountSections(template) {
  const isService = isServiceTemplate(template);

  return ACCOUNT_TABS.map((section) =>
    section.key === "orders"
      ? { ...section, label: isService ? "Bookings" : "Orders" }
      : section,
  );
}

/*
 * The same list, minus Profile.
 *
 * The menu's identity card now carries an "Edit profile" action, so the menu
 * itself no longer lists Profile as a row. Profile stays in ACCOUNT_TABS (and
 * so in `?tab=` and the section sheet's heading) - only the menu's copy drops
 * it, which is why this is a filter rather than an edit to the source list.
 */
export function getMenuSections(template) {
  return getAccountSections(template).filter(
    (section) => section.key !== PROFILE_TAB_KEY,
  );
}

/* The label for one section key, relabelled for booking businesses. */
export function getAccountSectionLabel(key, template) {
  return (
    getAccountSections(template).find((section) => section.key === key)
      ?.label || "Account"
  );
}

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
        accessToken: data.accessToken,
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
  /* False when the store hasn't enabled the customerWallet feature
     (the route answers enabled:false) - mirrors the membership tab. */
  const [enabled, setEnabled] = useState(true);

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
        setEnabled(data.enabled !== false);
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

  if (!enabled) {
    return (
      <Card className="p-8 text-center">
        <Wallet className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t offer wallet.
        </p>
      </Card>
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
              className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => setShowTopup(false)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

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
          className="w-full border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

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
                  className={`shrink-0 text-sm font-bold ${ tx.type === "credit" ? "text-green-600" : "text-red-600" }`}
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
   ADDRESS BOOK

   The saved-address editor used inside Profile. Kept local to the card so it
   can be published with the name/email in the same PATCH, rather than each row
   firing its own request.
   ========================================================= */

function AddressBook({ value, onChange }) {
  const { primary } = useTenantTheme();

  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({ label: "", line: "" });

  const beginAdd = () => {
    setEditingId("new");
    setDraft({ label: "", line: "" });
  };

  const beginEdit = (address) => {
    setEditingId(address.id);
    setDraft({ label: address.label || "", line: address.line || "" });
  };

  const cancel = () => {
    setEditingId(null);
    setDraft({ label: "", line: "" });
  };

  const commit = () => {
    const line = draft.line.trim();

    if (!line) {
      toast.error("Enter the full address");
      return;
    }

    const label = draft.label.trim();

    if (editingId === "new") {
      onChange([
        ...value,
        {
          id: newAddressId(),
          label,
          line,
          /* The first address becomes the default automatically. */
          isDefault: value.length === 0,
        },
      ]);
    } else {
      onChange(
        value.map((address) => {
          if (address.id !== editingId) return address;

          const updatedAddress = { ...address, label, line };

          if (address.line.trim() !== line) {
            delete updatedAddress.latitude;
            delete updatedAddress.longitude;
          }

          return updatedAddress;
        }),
      );
    }

    cancel();
  };

  const remove = (id) => {
    const next = value.filter((address) => address.id !== id);

    /* Never leave the list without a default when it is non-empty. */
    if (next.length && !next.some((address) => address.isDefault)) {
      next[0] = { ...next[0], isDefault: true };
    }

    onChange(next);
  };

  const makeDefault = (id) => {
    onChange(
      value.map((address) => ({ ...address, isDefault: address.id === id })),
    );
  };

  const draftFields = (
    <div className="space-y-2 rounded-lg border bg-neutral-50 p-3">
      <Input
        placeholder="Label (Home, Office)"
        value={draft.label}
        maxLength={40}
        onChange={(e) =>
          setDraft((current) => ({ ...current, label: e.target.value }))
        }
      />

      <textarea
        rows={2}
        maxLength={500}
        placeholder="Full address with area, city, state and PIN code"
        value={draft.line}
        onChange={(e) =>
          setDraft((current) => ({ ...current, line: e.target.value }))
        }
        className="w-full resize-none"
      />

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={cancel}
          style={{
            backgroundColor: `${primary}12`,
            borderColor: `${primary}70`,
            color: primary,
          }}
        >
          Cancel
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={commit}
          style={{
            backgroundColor: primary,
            borderColor: primary,
            color: getReadableColor(primary),
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1.5">
          <MapPin className="h-4 w-4" />
          Saved addresses
        </Label>

        {editingId === null && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={beginAdd}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add
          </Button>
        )}
      </div>

      {value.length === 0 && editingId === null && (
        <p className="text-xs text-muted-foreground">
          No saved addresses yet. Add one for faster checkout.
        </p>
      )}

      {value.map((address) =>
        editingId === address.id ? (
          <div key={address.id}>{draftFields}</div>
        ) : (
          <div
            key={address.id}
            className="flex items-start justify-between gap-3 rounded-lg border p-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {address.label || "Address"}

                {address.isDefault && (
                  <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                    Default
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-xs text-muted-foreground">
                {address.line}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {!address.isDefault && (
                <button
                  type="button"
                  title="Set as default"
                  aria-label="Set as default"
                  onClick={() => makeDefault(address.id)}
                  className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-neutral-100 hover:text-foreground"
                >
                  <Star className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                title="Edit address"
                aria-label="Edit address"
                onClick={() => beginEdit(address)}
                className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-neutral-100 hover:text-foreground"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                title="Delete address"
                aria-label="Delete address"
                onClick={() => remove(address.id)}
                className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ),
      )}

      {editingId === "new" && draftFields}
    </div>
  );
}

/* =========================================================
   ADDRESSES TAB

   The standalone “Manage addresses” entry.

   The saved-address book used to live only inside Profile, and the menu does
   not list Profile at all - the menu's profile entry is the “Edit profile”
   button in the identity card - so a customer looking for an Addresses row
   in the profile menu found nothing.

   This section surfaces the same book (and the same editor) as a first-class
   menu item: keep as many addresses as you need for delivery and mark exactly
   one as the default. `normalizeAddresses` guarantees the list never holds
   two defaults; the star on a row picks which one it is. The default is what
   the header's “Deliver to” line and the checkout prefill both read, so
   moving it here takes effect everywhere at once.
   ========================================================= */

function AddressesTab({ customer, slug, onSaved }) {
  const { primary } = useTenantTheme();

  const { adoptSession } = useStorefrontSession();

  const [addresses, setAddresses] = useState(() =>
    normalizeAddresses(customer.addresses),
  );
  const [saving, setSaving] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState(() =>
    normalizeAddresses(customer.addresses),
  );

  /*
   * Re-synced when the account page refreshes the profile from the server and
   * replaces the `customer` prop - `useState` only reads its initializer once,
   * so without this an address added in another tab would never appear here.
   */
  useEffect(() => {
    setAddresses(normalizeAddresses(customer.addresses));
    setSavedAddresses(normalizeAddresses(customer.addresses));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.id, customer.addresses]);

  const isDirty = JSON.stringify(addresses) !== JSON.stringify(savedAddresses);

  const save = async () => {
    setSaving(true);

    try {
      const stored = getStoredCustomer(slug || customer._slug);

      if (!stored) {
        throw new Error("Please sign in again to save your addresses");
      }

      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${stored.token}`,
        },
        body: JSON.stringify({ addresses }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to save");

      /*
       * Published through the shared session so the header's "Deliver to"
       * line and the avatar menu update now rather than on the next
       * navigation - same reason ProfileTab does it this way.
       */
      adoptSession({ accessToken: stored.token, customer: data.customer });

      setSavedAddresses(
        normalizeAddresses(data.customer?.addresses ?? addresses),
      );

      toast.success("Addresses saved");
      onSaved?.(data.customer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => setAddresses(savedAddresses);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Save every place you order to. The one marked{" "}
        <span className="font-semibold text-foreground">Default</span> is
        prefilled at checkout and shown as your delivery address - tap the star
        on any other address to move it.
      </p>

      <Card className="space-y-4 p-5">
        <AddressBook value={addresses} onChange={setAddresses} />

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            className="h-11 flex-1 rounded-xl border-0 text-xs font-extrabold disabled:cursor-not-allowed"
            style={{
              backgroundColor: primary,
              borderColor: primary,
              color: getReadableColor(primary),
            }}
            onClick={save}
            disabled={saving || !isDirty}
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <MapPin className="mr-2 h-4 w-4" />
            )}
            Save Changes
          </Button>

          {isDirty && (
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl text-xs font-extrabold"
              style={{
                backgroundColor: `${primary}12`,
                borderColor: `${primary}55`,
                color: primary,
              }}
              onClick={discard}
              disabled={saving}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Discard
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

/* =========================================================
   PROFILE TAB
========================================================= */

function ProfileTab({ customer, onSaved, onBack, backLabel }) {
  /*
   * Saving a name has to go through the shared session too. Writing the key
   * here alone is what left the account header showing the old name until the
   * next page load, while this screen already showed the new one.
   */
  const { adoptSession } = useStorefrontSession();
  const { primary } = useTenantTheme();

  const [name, setName] = useState(customer.name || "");
  const [email, setEmail] = useState(customer.email || "");
  const [addresses, setAddresses] = useState(() =>
    normalizeAddresses(customer.addresses),
  );
  const [saving, setSaving] = useState(false);

  /*
   * The account page mounts with the cached session and then refreshes the
   * profile from the server, which replaces the `customer` prop. `useState`
   * only reads its initializer once, so without this the fields would keep the
   * cached values - most visibly the address list, which arrives empty in a
   * session saved before the first address was added and never appeared.
   */
  useEffect(() => {
    setName(customer.name || "");
    setEmail(customer.email || "");
    setAddresses(normalizeAddresses(customer.addresses));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.id, customer.name, customer.email, customer.addresses]);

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
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          addresses,
        }),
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
        it needs its own way out when it is shown as a section of the account
        page. Inside the mobile section sheet the down-arrow already closes it,
        so no back button is rendered there.
      */}
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="mb-3 flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {backLabel || "account"}
        </button>
      ) : null}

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
          {/* <Label htmlFor="profile-email">Email (optional)</Label>
          <Input
            id="profile-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          /> */}
          <div className="flex items-center gap-2 rounded-lg border bg-neutral-50 px-3 py-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" />
            {normalizePhone(customer.phone)}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Phone</Label>
          <div className="flex items-center gap-2 rounded-lg border bg-neutral-50 px-3 py-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" />
            {normalizePhone(customer.phone)}
          </div>
        </div>

        <div className="border-t pt-4">
          <AddressBook value={addresses} onChange={setAddresses} />
        </div>

        <Button
          variant="outline"
          className="w-full border-0 text-sm font-extrabold disabled:cursor-not-allowed"
          style={{
            backgroundColor: primary,
            borderColor: primary,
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
  ready: "bg-teal-100 text-teal-800",
  in_transit: "bg-indigo-100 text-indigo-800",
  completed: "bg-green-100 text-green-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

/*
 * Payment state, which is deliberately separate from the order status: an
 * order can be `completed` and still `unpaid`, or `pending` and already
 * `paid` on account. Shown alongside the status so the customer can see the
 * two answers independently.
 */
const PAYMENT_STYLES = {
  paid: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  unpaid: "bg-neutral-100 text-neutral-600",
};

function OrdersTab({ slug, scope: scopeProp, onScopeChange }) {
  const router = useRouter();
  const [orders, setOrders] = useState(null);

  /*
   * The store's payment settings decide whether an unpaid order gets a Pay
   * Now button here. Best-effort: if this public request fails, the order
   * history still renders and simply hides the button.
   */
  const [tenant, setTenant] = useState(null);

  /*
   * "Recent" is the default view: the last 30 days, which is what a shopper is
   * almost always looking for. "All" keeps the full history reachable without
   * making the common case scroll past old orders.
   *
   * Optionally controlled: the account page owns the scope so its "View all
   * orders" confirmation banner can switch this list to All. Left uncontrolled
   * (the phone section sheet) it keeps its own state, so both hosts work from
   * the same component.
   */
  const [internalScope, setInternalScope] = useState("recent");

  const scope = scopeProp ?? internalScope;

  const setScope = onScopeChange || setInternalScope;

  /*
   * Set when the request itself failed, as opposed to returning no rows.
   *
   * These two used to be the same state: any response without an `orders`
   * key - including a 500 - fell through to `setOrders([])` and rendered
   * "No orders yet." A broken history endpoint therefore looked exactly
   * like a customer who has never ordered, which is how a malformed SQL
   * join went unnoticed while orders were plainly visible to the store.
   */
  const [loadError, setLoadError] = useState(null);

  const [attempt, setAttempt] = useState(0);

  const [cancellingId, setCancellingId] = useState(null);

  /*
   * Cancelling an unconfirmed record is the one thing a customer may change
   * here. The server re-checks that the record is still `pending` (and that no
   * money has moved on it), so a stale card that has since been confirmed
   * fails closed with its message rather than silently winning the race.
   */
  const cancelOrder = async (orderId) => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      toast.error("Please sign in again to cancel.");

      return;
    }

    setCancellingId(orderId);

    try {
      const res = await fetch(
        `/api/customer/orders/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${stored.token}`,
          },
          body: JSON.stringify({ action: "cancel" }),
        },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Could not cancel the order");
      }

      setOrders((prev) =>
        (prev || []).map((order) =>
          order.id === orderId ? { ...order, status: "cancelled" } : order,
        ),
      );

      toast.success(
        data.alreadyCancelled
          ? "This order was already cancelled"
          : "Order cancelled",
      );
    } catch (error) {
      toast.error(error.message || "Could not cancel the order");
    } finally {
      setCancellingId(null);
    }
  };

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

  useEffect(() => {
    if (!slug) return undefined;

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then((data) => {
        if (!cancelled) setTenant(data.tenant || null);
      })
      .catch(() => {
        // The order list is the page; payment settings are an enhancement.
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loadError) {
    return (
      <Card className="p-8 text-center">
        <XCircle className="mx-auto h-10 w-10 text-destructive/50" />
        <p className="mt-3 text-sm font-medium">{loadError}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This is not the same as having no orders - please try again.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
          <Button size="sm" variant="outline" className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
            Start shopping
          </Button>
        </Link>
      </Card>
    );
  }

  const recentCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

  /*
   * An order with no usable timestamp is kept in Recent rather than hidden -
   * dropping a row because its date could not be parsed is worse than showing
   * a slightly old one.
   */
  const recentOrders = orders.filter((order) => {
    if (!order.createdAt) return true;

    const created = new Date(order.createdAt).getTime();

    return Number.isNaN(created) || created >= recentCutoff;
  });

  const visibleOrders = scope === "all" ? orders : recentOrders;

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-lg border p-1">
        {[
          { key: "recent", label: "Recent" },
          { key: "all", label: "All" },
        ].map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => setScope(option.key)}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition ${ scope === option.key ? "bg-neutral-900 text-white" : "text-muted-foreground hover:bg-neutral-100" }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {!recentOrders.length && scope === "recent" && (
        <Card className="p-6 text-center">
          <p className="text-sm text-muted-foreground">
            No orders in the last 30 days.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={() => setScope("all")}
          >
            View all orders
          </Button>
        </Card>
      )}

      {visibleOrders.map((order) => {
        /*
         * `qty || 1` rather than `qty || 0`: a line with no quantity is
         * one of something, not none - the shape the booking route used
         * to write has no `qty` at all, and counting those as zero printed
         * "0 items" under a booking the customer had just made. The
         * business list has always read it this way (see
         * app/business/orders/page.js).
         */
        const itemCount = (order.items || []).reduce(
          (sum, item) => sum + Number(item.qty || 1),
          0,
        );

        const orderHref = getTenantUrl(slug, `/account/order/${order.id}`);

        const upiPayment = getUpiPaymentForOrder(tenant, order);
        const onlinePayable = canPayOnline(tenant, order);
        const onlineAmount = getOrderAmountDue(order);

        const isInteractiveTarget = (target) =>
          target instanceof Element && Boolean(target.closest("a, button"));

        /*
         * Long custom labels (e.g. "Pending Payment Confirmation") used to sit
         * in the right-hand amount column and squeeze the item summary into a
         * narrow vertical stack. They now live directly under the order id and
         * are clipped to one line, with the full value kept as a title.
         */
        const statusLabel =
          getStatusLabel(
            resolveOrderStatusSettings(tenant),
            kindForMode(order.mode),
            order.status,
          ) ||
          getOrderStatusLabel(order.status) ||
          "Pending";

        const paymentLabel = order.paymentStatus
          ? order.paymentType
            ? `${order.paymentType} · ${
                order.paymentStatus === "pending"
                  ? "Pending payment"
                  : order.paymentStatus
              }`
            : order.paymentStatus === "pending"
              ? "Pending payment"
              : order.paymentStatus
          : "";

        const itemSummary = (order.items || [])
          .slice(0, 3)
          .map((item) => {
            /*
             * Every option that qualifies the item - variant, add-ons,
             * message and note - folded into the summary so the card stays
             * compact but still says what was sold.
             */
            const qualifiers = formatOrderItemOptions(item, {
              messageLabel: resolveProductMessage(tenant).label,
              includeNotes: false,
            });

            return `${item.qty || 1} × ${item.name}${
              qualifiers.length > 0 ? ` (${qualifiers.join(", ")})` : ""
            }`;
          })
          .join(", ");

        const itemSummaryFull = `${itemSummary}${
          (order.items || []).length > 3
            ? ` +${order.items.length - 3} more`
            : ""
        }`;

        const orderDate = order.createdAt
          ? new Date(order.createdAt).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "";

        const modeLine = `${order.mode || "order"} · ${itemCount} item${
          itemCount !== 1 ? "s" : ""
        }`;

        const staySummary = hasStayDetails(order)
          ? formatStaySummary(stayDetailsFromOrder(order), {
              includeTimes: true,
            })
          : "";

        return (
          <Card
            key={order.id}
            role="button"
            tabIndex={0}
            aria-label={`Open order ${String(order.id).slice(0, 8).toUpperCase()}`}
            onClick={(event) => {
              if (isInteractiveTarget(event.target)) return;

              router.push(orderHref);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              if (isInteractiveTarget(event.target)) return;

              event.preventDefault();
              router.push(orderHref);
            }}
            className="cursor-pointer p-4 transition hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <div className="space-y-2">
              {/* Status stays left; amount, payment mode, paid state and proof stay right. */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold">
                    #{String(order.id).slice(0, 8).toUpperCase()}
                  </div>

                  <div className="mt-1.5 flex min-w-0 items-center">
                    <span
                      title={statusLabel}
                      className={`min-w-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase leading-tight ${ STATUS_STYLES[order.status] || "bg-neutral-100 text-neutral-700" }`}
                    >
                      <span className="block truncate">{statusLabel}</span>
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="text-sm font-bold">{inr(order.total)}</div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {paymentLabel && (
                      <span
                        title={paymentLabel}
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase leading-tight ${ PAYMENT_STYLES[order.paymentStatus] || "bg-neutral-100 text-neutral-600" }`}
                      >
                        {paymentLabel}
                      </span>
                    )}

                    {order.paymentScreenshot && (
                      <a
                        href={order.paymentScreenshot}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 hover:underline"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={order.paymentScreenshot}
                          alt=""
                          className="h-4 w-4 rounded object-cover"
                        />
                        Proof
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Items, variants and add-ons use the whole card width on one line. */}
              {itemSummaryFull && (
                <div
                  title={itemSummaryFull}
                  className="truncate text-xs leading-relaxed text-muted-foreground"
                >
                  {itemSummaryFull}
                </div>
              )}

              {/* Mode, item count and date share one full-width line. */}
              <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
                <span className="shrink-0 capitalize">{modeLine}</span>

                {orderDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="min-w-0 truncate">{orderDate}</span>
                  </>
                )}
              </div>

              {staySummary && (
                <div
                  title={staySummary}
                  className="truncate text-[11px] text-muted-foreground"
                >
                  {staySummary}
                </div>
              )}

              {(Number(order.membershipDiscount || 0) > 0 ||
                Number(order.membershipWalletPaid || 0) > 0 ||
                Number(order.walletApplied || 0) > 0 ||
                Number(order.discount || 0) > 0 ||
                order.membershipApplied === false) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                  {Number(order.membershipDiscount || 0) > 0 && (
                    <span>
                      Membership discount −{inr(order.membershipDiscount)}
                      {(order.membershipItems || []).length > 0
                        ? ` (${order.membershipItems.length} item${order.membershipItems.length !== 1 ? "s" : ""})`
                        : ""}
                    </span>
                  )}
                  {/*
                    The discount above is the benefit on the bill; this is the
                    credit actually drawn from the membership balance. They
                    differ on a short allowance, so both are shown.
                  */}
                  {Number(order.membershipWalletPaid || 0) > 0 && (
                    <span>
                      Membership credit used {inr(order.membershipWalletPaid)}
                    </span>
                  )}
                  {Number(order.membershipDiscount || 0) <= 0 &&
                    Number(order.membershipWalletPaid || 0) <= 0 &&
                    order.membershipApplied === false && (
                      <span>Membership not applied</span>
                    )}
                  {/*
                    walletApplied includes the membership draw, so the
                    general-wallet line nets it out to avoid showing the same
                    rupees twice.
                  */}
                  {Number(order.walletApplied || 0) -
                    Number(order.membershipWalletPaid || 0) >
                    0 && (
                    <span>
                      Wallet{" "}
                      {inr(
                        Number(order.walletApplied || 0) -
                          Number(order.membershipWalletPaid || 0),
                      )}
                    </span>
                  )}
                  {Number(order.discount || 0) > 0 && (
                    <span>Points −{inr(order.discount)}</span>
                  )}
                </div>
              )}
            </div>

            {onlinePayable && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 pt-3">
                <span className="text-xs font-semibold text-amber-700">
                  Pending payment · {inr(onlineAmount)}
                </span>

                <OnlinePayButton
                  slug={slug}
                  orderId={order.id}
                  label="Pay Now"
                  className="h-7 border-amber-600 bg-amber-600 px-2 text-[11px] text-white hover:bg-amber-700"
                  onSuccess={() => setAttempt((n) => n + 1)}
                />
              </div>
            )}

            {!onlinePayable && upiPayment && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <span className="text-xs font-medium text-emerald-700">
                  Pay {inr(upiPayment.amount)} by UPI
                </span>

                <UpiPayButton
                  payment={upiPayment}
                  label="Pay Now"
                  size="sm"
                  className="h-7 border-emerald-600 bg-emerald-600 px-2 text-[11px] text-white hover:bg-emerald-700"
                />
              </div>
            )}

            {/*
             * The invoice for this order, once one exists.
             *
             * Issued automatically the moment the order is completed, so this
             * is the row a customer comes back to when they want a receipt -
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
                href={withInvoiceReturnTo(
                  getTenantUrl(
                    slug,
                    `/invoice/${encodeURIComponent(
                      order.invoiceNumber || order.invoiceId,
                    )}`,
                  ),
                )}
                className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-primary hover:underline"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    View invoice
                    {order.invoiceNumber ? ` · ${order.invoiceNumber}` : ""}
                  </span>
                </span>

                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            )}
            {String(order.status || "").toLowerCase() === "pending" && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3">
                <span className="text-[11px] text-muted-foreground">
                  Not confirmed yet - you can still cancel.
                </span>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={cancellingId === order.id}
                  onClick={() => cancelOrder(order.id)}
                  className="h-7 shrink-0 border-destructive/40 px-2 text-[11px] text-destructive hover:bg-destructive/10"
                >
                  {cancellingId === order.id ? (
                    <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="mr-1 h-3.5 w-3.5" />
                  )}
                  Cancel order
                </Button>
              </div>
            )}

            <Link
              href={orderHref}
              className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-primary hover:underline"
            >
              <span>View order details</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          </Card>
        );
      })}
    </div>
  );
}

/* =========================================================
   MEMBERSHIP TAB

   The member's own plan, and - for a shared run - who else is
   in the pot and what everyone has redeemed. A cohort member
   shows their name, or their number when the counter enrolled
   them without one; the API sends nothing else.
   ========================================================= */

const formatDate = (value) => {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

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

  if (phone) return normalizePhone(phone);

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
            className="mt-4 border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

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

      {/* SHARED RUN - pool, members, activity */}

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

            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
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
                  Credit used
                </p>
                <p className="mt-0.5 text-sm font-bold text-red-600">
                  {inr(shared.pool.used)}
                </p>
              </div>

              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Discount applied
                </p>
                <p className="mt-0.5 text-sm font-bold text-green-700">
                  {inr(shared.pool.saved)}
                </p>
              </div>

              <div className="rounded-xl bg-green-50 p-2.5">
                <p className="text-[10px] uppercase text-green-600">Left</p>
                <p className="mt-0.5 text-sm font-bold text-green-700">
                  {inr(shared.pool.remaining)}
                </p>
              </div>
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Credit used is money drawn from the pool; discount applied is the
              benefit granted on those bills.
            </p>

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
                <div
                  key={member.customerId}
                  className={`p-3 ${ member.isSelf ? "rounded-lg bg-amber-50 ring-1 ring-amber-200" : "" }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-medium">
                      {memberLabel(member.name, member.phone)}
                      {member.isSelf ? (
                        <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                          You
                        </span>
                      ) : null}
                    </p>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${ member.status === "active" ? "bg-green-100 text-green-700" : "bg-neutral-100 text-neutral-600" }`}
                    >
                      {member.status}
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    contributed {inr(member.contributed)} · used{" "}
                    <span className="font-semibold text-red-600">
                      {inr(member.used)}
                    </span>{" "}
                    · discount{" "}
                    <span className="font-semibold text-green-700">
                      {inr(member.saved)}
                    </span>{" "}
                    ·{" "}
                    <span className="font-semibold text-green-700">
                      {inr(member.remaining)} left
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-bold">Recent activity</h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Every benefit redeemed from the shared balance - the credit drawn
              from the pool, and the discount applied on the bill.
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

                      {/*
                        Credit drawn from the pool is the money movement;
                        the discount is the benefit granted on the bill.
                        They differ on a short allowance, so both are shown
                        rather than labelling the discount as a deduction.
                      */}
                      <div className="shrink-0 text-right">
                        <span className="block text-sm font-bold text-red-600">
                          −{inr(entry.deducted)}
                        </span>
                        <span className="mt-0.5 block text-[10px] font-semibold text-green-700">
                          {inr(entry.discountAmount)} discount
                        </span>
                      </div>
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
        /* Solo member - their own contribution ledger. */

        <Card className="p-5">
          <h2 className="text-sm font-bold">Your balance</h2>

          <div className="mt-3 grid grid-cols-2 gap-2 text-center">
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
                Credit used
              </p>
              <p className="mt-0.5 text-sm font-bold text-red-600">
                {inr(mine.deducted ?? mine.used)}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Discount applied
              </p>
              <p className="mt-0.5 text-sm font-bold text-green-700">
                {inr(mine.saved)}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 p-2.5">
              <p className="text-[10px] uppercase text-green-600">Left</p>
              <p className="mt-0.5 text-sm font-bold text-green-700">
                {inr(mine.remaining)}
              </p>
            </div>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Credit used is what was drawn from your prepaid balance; discount
            applied is the benefit you received on those bills.
          </p>
        </Card>
      )}
    </div>
  );
}

/* =========================================================
   ACCOUNT PAGE
========================================================= */

/* =========================================================
   COUPONS TAB

   The customer's own share code, the friends they have brought in, and
   the wallet credit those coupons have actually paid. Only shows when
   the store runs a coupon program - the API sends isActive: false
   otherwise, so the tab renders nothing rather than an empty shell.
   ========================================================= */

const COUPON_STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800",
  qualified: "bg-blue-100 text-blue-800",
  credited: "bg-green-100 text-green-800",
  expired: "bg-neutral-100 text-neutral-600",
  rejected: "bg-red-100 text-red-700",
};

const COUPON_STATUS_LABELS = {
  pending: "Joined - waiting for their first order",
  qualified: "Order completed - reward on the way",
  credited: "Reward credited",
  expired: "Expired before their first order",
  rejected: "Not eligible",
};

function CouponsTab({ slug }) {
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
      const res = await fetch("/api/customer/coupons", {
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
          This store doesn&apos;t run a coupon program.
        </p>
      </Card>
    );
  }

  /*
   * The message comes from the server rather than being assembled here.
   * There used to be two copies of this sentence - one in the client and one
   * behind /api/customer/coupons/share - which drift apart the moment either
   * is edited. Asking the endpoint also mints the code on demand, so this
   * works for a customer who has never shared before.
   */
  const share = async () => {
    setSharing(true);

    try {
      const res = await fetch("/api/customer/coupons/share", {
        method: "POST",
        headers: { Authorization: `Bearer ${getStoredCustomer(slug)?.token}` },
      });

      if (!res.ok) throw new Error("Could not build your coupon link");

      const { code, message } = await res.json();

      /* Prefer the native sheet so the customer can pick WhatsApp directly,
         which is where these links actually travel in this market. */
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          /* `message` already ends with the link, so it must not also be
             passed as `url` - the sheet would render it twice. */
          await navigator.share({ title: "Coupon", text: message });

          return;
        } catch (error) {
          /* A dismissed share sheet is not a failure worth reporting. */
          if (error?.name === "AbortError") return;
        }
      }

      try {
        await navigator.clipboard.writeText(message);

        toast.success("Coupon copied to clipboard");
      } catch {
        toast.error("Could not copy - your code is " + code);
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

  const coupons = data.coupons || [];
  const stats = data.stats || {};

  return (
    <div className="space-y-4">
      {/* THE CODE THAT BROUGHT THIS CUSTOMER IN */}
      {data.sharedBy && (
        <Card className="border-green-200 bg-green-50 p-4">
          <div className="flex items-start gap-3">
            <Gift className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />

            <div className="min-w-0">
              <p className="text-sm font-semibold text-green-900">
                {data.sharedBy.sharerCredited
                  ? `${data.sharedBy.firstName} shared their coupon with you`
                  : "You were invited by " + data.sharedBy.firstName}
              </p>

              {/* The bonus is credited the moment the code binds, so the
                  honest thing to say is "in your wallet" - not "will be
                  credited after your first order". It stops being there if
                  an order is cancelled, and it drops as it is spent, so the
                  amount shown is what is genuinely left rather than the
                  original reward. */}
              {data.sharedBy.rewardAmount > 0 &&
                (data.sharedBy.bonusAvailable > 0 ? (
                  <p className="mt-1 text-xs text-green-800">
                    {inr(data.sharedBy.bonusAvailable)} is in your wallet
                    {data.sharedBy.bonusApplied > 0
                      ? ` - ${inr(data.sharedBy.bonusApplied)} of your ${inr(
                          data.sharedBy.rewardAmount,
                        )} bonus has been used.`
                      : " - use it on your next order."}
                  </p>
                ) : data.sharedBy.bonusHeld ? (
                  /* Credited, not reversed, and none of it left: spent. */
                  <p className="mt-1 text-xs text-green-800">
                    Your {inr(data.sharedBy.rewardAmount)} bonus has been used.
                    Thanks for ordering with us.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-amber-800">
                    Your {inr(data.sharedBy.rewardAmount)} bonus was reversed
                    when an order was cancelled. It comes back if you complete
                    an order.
                  </p>
                ))}

              {!data.sharedBy.sharerCredited && data.sharedBy.bonusHeld && (
                <p className="mt-1 text-xs text-green-800">
                  {data.sharedBy.firstName} gets{" "}
                  {inr(data.sharedBy.sharerRewardAmount)} once you complete your
                  first order.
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
          Your coupon code
        </div>

        <div className="mt-2 flex items-center gap-3">
          <span className="font-mono text-3xl font-bold tracking-[0.2em]">
            {data.code || "-"}
          </span>

          {data.code && (
            <button
              type="button"
              onClick={copyCode}
              aria-label="Copy coupon code"
              className="rounded-lg p-2 transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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

        {data.program?.sharerRewardAmount > 0 && (
          <p className="mt-3 text-sm opacity-90">
            You earn{" "}
            <span className="font-bold">
              {inr(data.program.sharerRewardAmount)}
            </span>{" "}
            in wallet credit every time a friend you shared with completes their
            first order.
          </p>
        )}

        {data.program?.redeemerRewardAmount > 0 && (
          <p className="mt-1 text-xs opacity-80">
            They get {inr(data.program.redeemerRewardAmount)} in their wallet
            straight away.
          </p>
        )}

        {data.code && (
          <Button
            variant="secondary"
            className="mt-4 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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

      {/* COUPON LIST */}
      {coupons.length === 0 ? (
        <Card className="p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">
            No coupons yet - share your code to get started.
          </p>
        </Card>
      ) : (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Your coupons</h2>

          <div className="divide-y">
            {coupons.map((coupon) => (
              <div key={coupon.id} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {coupon.redeemerName || "New customer"}
                    </p>

                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${ COUPON_STATUS_STYLES[coupon.status] || "bg-neutral-100 text-neutral-600" }`}
                    >
                      {COUPON_STATUS_LABELS[coupon.status] || coupon.status}
                    </span>
                  </div>

                  <div className="shrink-0 text-right text-xs">
                    {coupon.sharerCreditedAt ? (
                      <>
                        <p className="text-sm font-bold text-green-600">
                          +{inr(coupon.sharerRewardAmount)}
                        </p>
                        <p className="text-muted-foreground">to your wallet</p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">
                        {inr(coupon.sharerRewardAmount)} pending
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

export {
  ACCOUNT_TABS,
  PROFILE_TAB_KEY,
  VALID_TAB_KEYS,
  formatDate,
  memberLabel,
  LoginView,
  OrdersTab,
  WalletTab,
  MembershipTab,
  CouponsTab,
  AddressesTab,
  ProfileTab,
};
