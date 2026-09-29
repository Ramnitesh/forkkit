"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  UserRound,
  Phone,
  ShieldQuestion,
  Wallet,
  Sparkles,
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
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { getTenantUrl } from "@/lib/navigation";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/* =========================================================
   LOCAL STORAGE KEYS (per-tenant so one browser can hold
   accounts for multiple stores)
========================================================= */

const tokenKey = (slug) => `indocia-customer-token-${slug}`;
const customerKey = (slug) => `indocia-customer-${slug}`;

/*
 * Account tabs. Declared at module level so the `?tab=` deep link below
 * can validate against the same source of truth as the tab strip.
 *
 * "Membership" is the long label, so the strip tightens its padding and
 * truncates rather than letting a fourth tab overflow a max-w-md row.
 */
const ACCOUNT_TABS = [
  { key: "orders", label: "Orders", icon: Package },
  { key: "wallet", label: "Wallet", icon: Wallet },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "profile", label: "Profile", icon: UserRound },
];

export function getStoredCustomer(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    const token = localStorage.getItem(tokenKey(slug));
    const customer = localStorage.getItem(customerKey(slug));

    if (!token || !customer) return null;

    return { token, customer: JSON.parse(customer) };
  } catch {
    return null;
  }
}

/* =========================================================
   LOGIN VIEW
========================================================= */

function LoginView({ slug, onLoggedIn }) {
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const sendOtp = async () => {
    const clean = phone.replace(/\D/g, "");

    if (clean.length !== 10) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }

    setSending(true);

    try {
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
      const res = await fetch("/api/customer/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone.replace(/\D/g, ""),
          code,
          tenantSlug: slug,
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Invalid OTP");

      localStorage.setItem(tokenKey(slug), data.accessToken);
      localStorage.setItem(customerKey(slug), JSON.stringify(data.customer));

      toast.success(`Welcome${data.customer?.name ? `, ${data.customer.name}` : ""}!`);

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
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white">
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

            <Button
              className="w-full bg-gradient-to-r from-orange-500 to-rose-500"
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
              className="w-full bg-gradient-to-r from-orange-500 to-rose-500"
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
      <Card className="bg-gradient-to-br from-orange-500 to-rose-500 p-5 text-white">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wide text-white/80">
              Wallet balance
            </div>
            <div className="mt-1 text-3xl font-bold">{inr(balance)}</div>
          </div>
          <Wallet className="h-10 w-10 text-white/70" />
        </div>

        <div className="mt-4 flex items-center gap-4 border-t border-white/20 pt-4">
          <div>
            <div className="text-xs text-white/80">Loyalty points</div>
            <div className="text-lg font-bold">{wallet?.points ?? 0}</div>
          </div>
          <div className="h-8 w-px bg-white/20" />
          <div>
            <div className="text-xs text-white/80">Lifetime spend</div>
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
              className="flex-1 bg-gradient-to-r from-orange-500 to-rose-500"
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
          className="w-full bg-gradient-to-r from-orange-500 to-rose-500"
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

function ProfileTab({ customer, onSaved }) {
  const [name, setName] = useState(customer.name || "");
  const [email, setEmail] = useState(customer.email || "");
  const [saving, setSaving] = useState(false);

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

      localStorage.setItem(customerKey(customer._slug), JSON.stringify(data.customer));

      toast.success("Profile saved");
      onSaved(data.customer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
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
        className="w-full bg-gradient-to-r from-orange-500 to-rose-500"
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

  useEffect(() => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    fetch("/api/customer/orders?limit=50", {
      headers: { Authorization: `Bearer ${stored.token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        } else {
          setOrders([]);
        }
      })
      .catch(() => setOrders([]));
  }, [slug]);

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
                    STATUS_STYLES[order.status] || "bg-neutral-100 text-neutral-700"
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
            className="mt-4 bg-gradient-to-r from-orange-500 to-rose-500"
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
              {shared.memberCount === 1 ? "" : "s"} contributing to one
              balance.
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
                        {memberLabel(
                          entry.customerName,
                          entry.customerPhone,
                        )}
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

export default function CustomerAccountPage() {
  const { slug } = useParams();

  const [bootstrapped, setBootstrapped] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [tab, setTab] = useState("orders");

  useEffect(() => {
    const stored = getStoredCustomer(slug);
    setCustomer(stored?.customer || null);
    setBootstrapped(true);
  }, [slug]);

  /*
   * Honour ?tab= so the membership page's "View members" link lands on
   * the Membership tab instead of the default Orders list. Read from
   * window.location rather than useSearchParams to keep the page out of
   * the static-rendering bailout that hook requires.
   */
  useEffect(() => {
    if (!bootstrapped) return;

    const requested = new URLSearchParams(window.location.search).get("tab");

    if (requested && ACCOUNT_TABS.some((t) => t.key === requested)) {
      setTab(requested);
    }
  }, [bootstrapped]);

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
        localStorage.setItem(customerKey(slug), JSON.stringify(data.customer));
        setCustomer({ ...data.customer, _slug: slug });
      }
    } catch {
      /* offline — keep cached copy */
    }
  }, [slug]);

  useEffect(() => {
    if (customer) {
      refreshProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  const logout = () => {
    localStorage.removeItem(tokenKey(slug));
    localStorage.removeItem(customerKey(slug));
    setCustomer(null);
    toast.success("Logged out");
  };

  if (!bootstrapped) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  const activeCustomer = customer ? { ...customer, _slug: slug } : null;

  return (
    <main className="min-h-screen bg-neutral-50 pb-10">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-md items-center justify-between px-4">
          <Link
            href={getTenantUrl(slug, "")}
            className="flex items-center gap-2 text-sm font-bold"
          >
            <ArrowLeft className="h-5 w-5" />
            Back to store
          </Link>

          {customer && (
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-md px-4 py-6">
        {!customer ? (
          <LoginView slug={slug} onLoggedIn={(c) => setCustomer({ ...c, _slug: slug })} />
        ) : (
          <>
            {/* GREETING */}
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-500 text-white">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-lg font-bold">
                  Hi{activeCustomer.name ? `, ${activeCustomer.name}` : ""} 👋
                </div>
                <div className="text-xs text-muted-foreground">
                  +91 {activeCustomer.phone}
                  {activeCustomer.tierName ? (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      <Crown className="h-3 w-3" />
                      {activeCustomer.tierName}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* TABS */}
            {/*
              Four labels in a max-w-md strip: "Membership" is the long
              one, so the padding and icon gap are tightened and the
              label truncates rather than wrapping or overflowing.
            */}
            <div className="mb-4 flex gap-1 rounded-xl bg-white p-1 shadow-sm">
              {ACCOUNT_TABS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-xs font-semibold transition ${
                    tab === key
                      ? "bg-neutral-900 text-white"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            {tab === "orders" && <OrdersTab slug={slug} />}
            {tab === "wallet" && <WalletTab customer={activeCustomer} slug={slug} />}
            {tab === "membership" && <MembershipTab slug={slug} />}
            {tab === "profile" && (
              <ProfileTab customer={activeCustomer} onSaved={setCustomer} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
