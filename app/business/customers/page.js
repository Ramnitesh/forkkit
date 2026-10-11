"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Contact,
  Loader2,
  Search,
  Plus,
  Crown,
  Wallet,
  ShoppingBag,
  UserRound,
  BadgeCheck,
  XCircle,
  RefreshCw,
  Gift,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { canAccess } from "@/lib/permissions";
import { useTenantStore } from "@/lib/tenant-store";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const SOURCE_STYLES = {
  order: "bg-orange-100 text-orange-700",
  booking: "bg-blue-100 text-blue-700",
  signup: "bg-green-100 text-green-700",
  walkin: "bg-neutral-100 text-neutral-600",
};

const SOURCE_LABELS = {
  order: "Order",
  booking: "Booking",
  signup: "Signed up",
  walkin: "Added",
};

/* Mirrors the badges on /business/membership so a member reads the same
   way on both pages. */
const MEMBERSHIP_STATUS_STYLES = {
  active: "bg-green-100 text-green-700",
  expired: "bg-neutral-100 text-neutral-500",
  cancelled: "bg-red-100 text-red-700",
};

const PAYMENT_TYPE_LABELS = {
  manual: "Manual",
  wallet: "Wallet",
};

const TILE = "rounded-lg bg-neutral-50 px-2.5 py-2";

/* Wallets are already paid in cash at the counter, so a renewal on
   "wallet" would double-charge the balance for a plan the customer is
   renewing rather than buying again. */
const RENEW_PAYMENT_TYPE = "manual";

function formatDate(value) {
  if (!value) return "—";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Percent used, clamped to 0-100, for the credit bar. */
function usedPercent(used, total) {
  const totalValue = Number(total || 0);

  if (totalValue <= 0) return 0;

  return Math.max(0, Math.min(100, (Number(used || 0) / totalValue) * 100));
}

function membershipStatus(membership) {
  return membership.effectiveStatus || membership.status || "active";
}

export default function BusinessCustomersPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  /*
   * `?add=1` opens the add dialog on arrival.
   *
   * This exists because the order and booking pages deliberately do NOT let
   * you type a customer's name and phone — a customer is a directory record,
   * and creating one from a bill would quietly fork the directory. But an
   * order with no customer linked still needs a way forward, and "go and add
   * the customer, then come back" is three extra steps if the add form is not
   * already on screen when you arrive.
   *
   * The param is dropped once it has been consumed, so a refresh does not
   * re-open a dialog the owner has already dismissed.
   */
  const wantsAdd = searchParams.get("add") === "1";
  const [addConsumed, setAddConsumed] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);

  /* Membership management inside the detail dialog */
  const [membershipBusy, setMembershipBusy] = useState("");
  const [topup, setTopup] = useState(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPayment, setTopupPayment] = useState(RENEW_PAYMENT_TYPE);

  /* Applying a referral code on the customer's behalf */
  const [referralCode, setReferralCode] = useState("");
  const [applyingReferral, setApplyingReferral] = useState(false);

  /*
   * Both dialog actions (membership renew/cancel, applying a referral code)
   * POST to endpoints that gate on a module. Read the module list off the
   * tenant the business layout already stored, and load this user's grants
   * so a read-only staff member never sees buttons that would 403.
   */
  const enabledModules = useTenantStore((state) =>
    Array.isArray(state.tenant?.enabledModules)
      ? state.tenant.enabledModules
      : [],
  );
  const [permissions, setPermissions] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    fetch("/api/business/me", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!payload?.user) return;

        setPermissions(
          Array.isArray(payload.user.permissions)
            ? payload.user.permissions
            : [],
        );
      })
      .catch(() => {
        setPermissions([]);
      });
  }, []);

  /*
   * Consume `?add=1` once, then take it back out of the URL.
   *
   * Reading it into state rather than deriving `showAdd` from the param each
   * render is what makes closing the dialog stick: a derived value would
   * re-open on the next keystroke anywhere on the page, and clearing the URL
   * without the guard would race the dialog's own close.
   */
  useEffect(() => {
    if (!wantsAdd || addConsumed) return;

    setShowAdd(true);
    setAddConsumed(true);

    const params = new URLSearchParams(searchParams.toString());

    params.delete("add");

    const query = params.toString();

    router.replace(query ? `/business/customers?${query}` : "/business/customers", {
      scroll: false,
    });
  }, [wantsAdd, addConsumed, searchParams, router]);

  const hasMembershipModule = enabledModules.includes("membership");
  const canManageMembership =
    canAccess(permissions, "membership", "edit") &&
    hasMembershipModule;

  /*
   * The apply-a-code action is gated the same way the endpoint is: the
   * referrals module plus the referrals "create" grant. Membership reads its
   * module list off the tenant the business layout already stored, so this
   * reuses that rather than adding a second fetch.
   */
  const hasReferralModule = enabledModules.includes("referrals");
  const canApplyReferral =
    hasReferralModule &&
    canAccess(permissions, "referrals", "create");

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch(
        `/api/business/customers?q=${encodeURIComponent(search)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);

    return () => clearTimeout(timer);
  }, [load, search]);

  async function openDetail(customerId) {
    setDetailLoading(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/customers/${customerId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setDetail(payload);
      setEditing(false);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDetailLoading(false);
    }
  }

  function openEdit() {
    setEditForm({
      name: detail.customer.name || "",
      email: detail.customer.email || "",
      phone: detail.customer.phone || "",
    });

    setEditing(true);
  }

  async function saveCustomer() {
    if (!editForm.name.trim()) {
      toast.error("Customer name is required");

      return;
    }

    const phone = editForm.phone.replace(/\D/g, "");

    if (phone.length !== 10) {
      toast.error("Enter a valid 10-digit mobile number");

      return;
    }

    setSaving(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/customers/${detail.customer.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editForm.name.trim(),
          email: editForm.email.trim(),
          phone,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to save");

      toast.success("Customer updated");

      setDetail((prev) => ({
        ...prev,
        customer: {
          ...prev.customer,
          name: editForm.name.trim(),
          email: editForm.email.trim() || null,
          phone,
        },
      }));
      setEditing(false);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive() {
    const next = detail.customer.isActive === false;

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/customers/${detail.customer.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: next }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to update");

      toast.success(next ? "Customer activated" : "Customer deactivated");

      setDetail((prev) => ({
        ...prev,
        customer: { ...prev.customer, isActive: next },
      }));

      load();
    } catch (error) {
      toast.error(error.message);
    }
  }

  /**
   * Membership mutations go through the membership endpoint so the
   * engine (renew, cancel, top-up) stays the single place that touches
   * balances. Refresh both the open dialog and the list afterwards —
   * a renew changes the header badge and the row.
   */
  async function membershipPost(body, successMessage) {
    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/membership", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Action failed");

      toast.success(successMessage);

      if (detail?.customer?.id) await openDetail(detail.customer.id);

      load();
    } catch (error) {
      toast.error(error.message);
    }
  }

  /**
   * Apply a referral code on this customer's behalf.
   *
   * Worth confirming first: this credits the customer's wallet immediately
   * and commits the account to that referrer for good. There is no undo —
   * removing a referral means editing the database, which is not something a
   * staff member should do because they typed the wrong code.
   */
  async function applyReferral() {
    const code = referralCode.trim();

    if (!code) {
      toast.error("Enter a referral code");

      return;
    }

    const name = detail.customer.name || detail.customer.phone;

    if (
      !confirm(
        `Apply referral code ${code} to ${name}? Their wallet is credited immediately, and this account can only be referred once.`,
      )
    ) {
      return;
    }

    setApplyingReferral(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/referrals/apply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ customerId: detail.customer.id, code }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Could not apply that code");

      /*
       * Name the money explicitly. "Applied" alone reads like a flag flipped;
       * the useful part of this action is that the customer can spend the
       * bonus on their next order straight away.
       */
      const bonus = Number(payload.bonus?.amount || 0);

      toast.success(
        bonus > 0
          ? `Code applied — ${inr(bonus)} added to their wallet`
          : "Referral code applied",
      );

      setReferralCode("");

      /* Reload so the dialog shows the new referral and its wallet credit. */
      if (detail?.customer?.id) await openDetail(detail.customer.id);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setApplyingReferral(false);
    }
  }

  async function renewMembership(membership) {
    if (
      !confirm(
        `Renew ${membership.planName} for ${
          detail.customer.name || detail.customer.phone
        }? ${inr(
          membership.pricePaid,
        )} will be recorded against the membership.`,
      )
    ) {
      return;
    }

    setMembershipBusy(membership.id);

    await membershipPost(
      {
        action: "enroll",
        planId: membership.planId,
        customerIds: [detail.customer.id],
        paymentType: RENEW_PAYMENT_TYPE,
      },
      "Membership renewed",
    );

    setMembershipBusy("");
  }

  async function cancelMembership(membership) {
    if (
      !confirm(
        `Cancel ${membership.planName}? Any unused membership credit is lost.`,
      )
    ) {
      return;
    }

    setMembershipBusy(membership.id);

    await membershipPost(
      { action: "cancel", membershipId: membership.id },
      "Membership cancelled",
    );

    setMembershipBusy("");
  }

  function openTopup(membership) {
    setTopup(membership);
    setTopupAmount("");
    setTopupPayment(RENEW_PAYMENT_TYPE);
  }

  async function saveTopup(event) {
    event.preventDefault();

    const amount = Math.max(0, Number(topupAmount || 0));

    if (!topup || amount <= 0) {
      toast.error("Enter an amount");

      return;
    }

    setMembershipBusy(topup.id);

    await membershipPost(
      {
        action: "add-contribution",
        membershipId: topup.id,
        amount,
        paymentType: topupPayment,
      },
      "Contribution added",
    );

    setMembershipBusy("");
    setTopup(null);
  }

  async function addCustomer(event) {
    event.preventDefault();

    setAdding(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/customers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to add");

      toast.success("Customer added");

      setForm({ name: "", phone: "", email: "" });

      setShowAdd(false);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const stats = data?.stats || {};

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Contact className="h-6 w-6 text-orange-500" />
            <h1 className="text-2xl font-bold">Customers</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Everyone who orders or books is captured here automatically.
          </p>
        </div>
        <Button onClick={() => setShowAdd(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add customer
        </Button>
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total customers</p>
          <p className="mt-1 text-2xl font-bold">{stats.total || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Wallet holders</p>
          <p className="mt-1 text-2xl font-bold">{stats.walletHolders || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Active members</p>
          <p className="mt-1 text-2xl font-bold">{stats.members || 0}</p>
        </Card>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone or email..."
          className="pl-9"
        />
      </div>

      {/* List */}
      {!data?.customers?.length ? (
        <Card className="p-10 text-center">
          <Contact className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-3 font-semibold">No customers yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Customers appear here automatically with their first order or
            booking.
          </p>
        </Card>
      ) : (
        <Card className="divide-y">
          {data.customers.map((customer) => (
            <button
              key={customer.id}
              onClick={() => openDetail(customer.id)}
              className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-neutral-50"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-500 text-sm font-bold text-white">
                {(customer.name || customer.phone || "?")
                  .charAt(0)
                  .toUpperCase()}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold">
                    {customer.name || "Unnamed"}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      SOURCE_STYLES[customer.source] || SOURCE_STYLES.walkin
                    }`}
                  >
                    {SOURCE_LABELS[customer.source] || "Customer"}
                  </span>
                  {customer.membershipName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                      <Crown className="h-3 w-3" />
                      {customer.membershipName}
                      {customer.membershipExpiresAt && (
                        <span className="font-medium opacity-70">
                          till {formatDate(customer.membershipExpiresAt)}
                        </span>
                      )}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {customer.phone} · last seen{" "}
                  {formatDate(customer.lastSeenAt || customer.createdAt)}
                  {customer.lastLoginAt && (
                    <> · logged in {formatDate(customer.lastLoginAt)}</>
                  )}
                </p>
              </div>

              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-xs text-muted-foreground">
                  {customer.ordersCount || 0} orders ·{" "}
                  {inr(customer.lifetimeSpend)} spent
                </p>
                <p className="mt-0.5 text-xs font-medium">
                  <Wallet className="mr-1 inline h-3 w-3" />
                  {inr(customer.walletBalance)} ·{" "}
                  {customer.points || 0} pts
                </p>
              </div>
            </button>
          ))}
        </Card>
      )}

      {/* Add dialog */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md p-6">
            <h2 className="text-lg font-bold">Add customer</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Walk-in customers can be added manually.
            </p>
            <form onSubmit={addCustomer} className="mt-4 space-y-4">
              <div>
                <Label>Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Customer name"
                  required
                />
              </div>
              <div>
                <Label>Phone *</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="10-digit mobile"
                  required
                />
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAdd(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={adding}>
                  {adding ? "Adding..." : "Add customer"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Detail dialog */}
      {detailLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <Loader2 className="h-6 w-6 animate-spin text-white" />
        </div>
      )}

      {detail && !detailLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="max-h-[85vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {editing ? (
                  <div className="space-y-2">
                    <div>
                      <Label>Name</Label>
                      <Input
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm({ ...editForm, name: e.target.value })
                        }
                        placeholder="Customer name"
                      />
                    </div>
                    <div>
                      <Label>Phone</Label>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg border bg-neutral-50 px-3 py-2 text-sm font-medium">
                          +91
                        </span>
                        <Input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={editForm.phone}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              phone: e.target.value
                                .replace(/\D/g, "")
                                .slice(0, 10),
                            })
                          }
                          placeholder="9876543210"
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        This is the number the customer logs in and receives
                        OTPs on. Changing it means they use the new number next
                        time.
                      </p>
                    </div>
                    <div>
                      <Label>Email</Label>
                      <Input
                        type="email"
                        value={editForm.email}
                        onChange={(e) =>
                          setEditForm({ ...editForm, email: e.target.value })
                        }
                        placeholder="Optional"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="text-lg font-bold">
                      {detail.customer.name || "Unnamed"}
                      {detail.customer.isActive === false && (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-red-700">
                          deactivated
                        </span>
                      )}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {detail.customer.phone}
                      {detail.customer.email
                        ? ` · ${detail.customer.email}`
                        : ""}
                    </p>
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {editing ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditing(false)}
                      disabled={saving}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="bg-gradient-to-r from-orange-500 to-rose-500"
                      onClick={saveCustomer}
                      disabled={saving}
                    >
                      {saving && (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      )}
                      Save
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={toggleActive}
                    >
                      {detail.customer.isActive === false
                        ? "Activate"
                        : "Deactivate"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={openEdit}>
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDetail(null)}
                    >
                      Close
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xs text-muted-foreground">Lifetime spend</p>
                <p className="text-sm font-bold">
                  {inr(detail.customer.lifetimeSpend)}
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xs text-muted-foreground">Wallet</p>
                <p className="text-sm font-bold">
                  {inr(detail.customer.walletBalance)}
                </p>
              </div>
              <div className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xs text-muted-foreground">Points</p>
                <p className="text-sm font-bold">{detail.customer.points}</p>
              </div>
            </div>

            {/* Referral */}
            <h3 className="mt-6 flex items-center gap-2 text-sm font-bold">
              <Gift className="h-4 w-4" /> Referral
            </h3>
            {detail.referredBy ? (
              <div className="mt-2 rounded-xl border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    Referred by {detail.referredBy.referrerName || "a friend"}
                  </span>
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-600">
                    Code {detail.referredBy.code}
                  </span>
                  {detail.referredBy.boundBy === "staff" && (
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                      Entered by staff
                    </span>
                  )}
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className={TILE}>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Joined via
                    </p>
                    <p className="mt-0.5 text-xs font-semibold">
                      {formatDate(detail.referredBy.referredAt)}
                    </p>
                  </div>
                  <div className={TILE}>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Their bonus
                    </p>
                    <p className="mt-0.5 text-xs font-semibold">
                      {inr(detail.referredBy.referredRewardAmount)}
                    </p>
                  </div>
                  <div className={TILE}>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Bonus status
                    </p>
                    <p className="mt-0.5 text-xs font-semibold">
                      {detail.referredBy.referrerCredited
                        ? "Referrer paid"
                        : detail.referredBy.bonusHeld
                          ? "In wallet"
                          : "Reversed"}
                    </p>
                  </div>
                </div>

                <p className="mt-2 text-xs text-muted-foreground">
                  {detail.referredBy.referrerCredited
                    ? "Their first order qualified, so the referrer has been paid. This account has no further referral to claim."
                    : "Their first order has not qualified yet, so cancelling an order reverses the bonus."}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No referral code applied to this account.
              </p>
            )}

            {/* The entry point. Hidden once a code is bound, because one
                account can only ever be referred once and the API would
                refuse — no reason to offer a button that cannot work. */}
            {!detail.referredBy && canApplyReferral && (
              <div className="mt-3 rounded-xl border border-dashed p-3">
                <Label className="text-xs">Apply a referral code</Label>
                <div className="mt-1.5 flex gap-2">
                  <Input
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") applyReferral();
                    }}
                    placeholder="e.g. 7KQ2MP"
                    maxLength={12}
                    autoCapitalize="characters"
                    className="uppercase"
                  />
                  <Button
                    size="sm"
                    disabled={applyingReferral || !referralCode.trim()}
                    onClick={applyReferral}
                  >
                    {applyingReferral && (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    )}
                    Apply
                  </Button>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Their wallet is credited as soon as the code is applied, and
                  the bonus is reversed if their order is cancelled.
                </p>
              </div>
            )}

            {!detail.referredBy && !canApplyReferral && hasReferralModule && (
              <p className="mt-2 text-xs text-muted-foreground">
                You do not have permission to apply referral codes.
              </p>
            )}

            {detail.referred?.length ? (
              <div className="mt-3">
                <p className="text-xs text-muted-foreground">
                  Referred {detail.referred.length}{" "}
                  {detail.referred.length === 1 ? "customer" : "customers"} ·{" "}
                  {inr(detail.referralEarned)} paid to their wallet
                </p>
                <div className="mt-1.5 divide-y rounded-xl border">
                  {detail.referred.map((referral) => (
                    <div
                      key={referral.id}
                      className="flex items-center justify-between p-3 text-sm"
                    >
                      <span className="truncate pr-2">
                        {referral.referredName || referral.referredPhone || "—"}
                      </span>
                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          referral.referrerCreditedAt
                            ? "text-green-600"
                            : "text-muted-foreground"
                        }`}
                      >
                        {referral.referrerCreditedAt
                          ? `+${inr(referral.referrerRewardAmount)}`
                          : "pending"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Orders */}
            <h3 className="mt-6 flex items-center gap-2 text-sm font-bold">
              <ShoppingBag className="h-4 w-4" /> Recent orders
            </h3>
            {detail.orders.length ? (
              <div className="mt-2 divide-y rounded-xl border">
                {detail.orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between p-3 text-sm"
                  >
                    <span className="capitalize">
                      {order.mode} · {formatDate(order.createdAt)}
                    </span>
                    <span className="font-semibold">
                      {inr(order.total)}{" "}
                      <span className="text-xs capitalize text-muted-foreground">
                        ({order.status})
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No orders yet.
              </p>
            )}

            {/* Memberships */}
            <h3 className="mt-6 flex items-center gap-2 text-sm font-bold">
              <Crown className="h-4 w-4" /> Memberships
            </h3>
            {detail.memberships.length ? (
              <div className="mt-2 space-y-3">
                {detail.memberships.map((membership) => {
                  const status = membershipStatus(membership);
                  const isActive = status === "active";
                  const busy = membershipBusy === membership.id;
                  const paid = Number(
                    membership.amountPaid || membership.pricePaid || 0,
                  );
                  const remaining = Number(membership.remaining || 0);
                  const creditUsed = Number(membership.discountReceived || 0);
                  const walletUsed = Number(membership.walletUsed || 0);
                  const saved = Number(membership.discountSaved || 0);
                  const totalSpend = Number(membership.totalSpend || 0);
                  const maxUses = Number(membership.maxUsesPerMembership || 0);
                  const uses = Number(membership.usesCount || 0);
                  const walletCredit = Number(membership.walletCredit || 0);

                  const tiles = [
                    {
                      label: "Member since",
                      value: formatDate(membership.startedAt),
                    },
                    {
                      label: "Valid till",
                      value: formatDate(membership.expiresAt),
                    },
                    { label: "Paid", value: inr(paid) },
                    {
                      label: "Discount",
                      value: membership.discountPercent
                        ? `${membership.discountPercent}% off`
                        : "—",
                    },
                    { label: "Credit left", value: inr(remaining) },
                    creditUsed > 0 && {
                      label: "Amount deducted",
                      value: inr(creditUsed),
                    },
                    saved > 0 && {
                      label: "Discount applied",
                      value: inr(saved),
                    },
                    walletUsed > 0 && {
                      label: "Wallet used",
                      value: inr(walletUsed),
                    },
                    totalSpend > 0 && {
                      label: "Spent via membership",
                      value: inr(totalSpend),
                    },
                    uses > 0 && {
                      label: "Uses",
                      value: `${uses}${maxUses ? `/${maxUses}` : ""}`,
                    },
                    walletCredit > 0 && {
                      label: "Wallet credit",
                      value: `${inr(walletCredit)} included`,
                    },
                    {
                      label: "Paid via",
                      value:
                        PAYMENT_TYPE_LABELS[membership.paymentType] ||
                        membership.paymentType ||
                        "—",
                    },
                  ].filter(Boolean);

                  return (
                    <div
                      key={membership.id}
                      className="rounded-xl border p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {membership.planName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                            MEMBERSHIP_STATUS_STYLES[status] ||
                            MEMBERSHIP_STATUS_STYLES.expired
                          }`}
                        >
                          {isActive ? (
                            <BadgeCheck className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {status}
                        </span>
                        {membership.sharedRunId && (
                          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                            Share · {inr(remaining)} left
                          </span>
                        )}
                        {membership.groupName && (
                          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-600">
                            {membership.groupName}
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {tiles.map((tile) => (
                          <div key={tile.label} className={TILE}>
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                              {tile.label}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold">
                              {tile.value}
                            </p>
                          </div>
                        ))}
                      </div>

                      {paid > 0 && (
                        <div className="mt-2.5">
                          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
                            <div
                              className="h-full rounded-full bg-amber-500"
                              style={{
                                width: `${usedPercent(creditUsed, paid)}%`,
                              }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {inr(creditUsed)} of {inr(paid)} membership credit
                            used
                          </p>
                        </div>
                      )}

                      {canManageMembership && isActive && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => renewMembership(membership)}
                          >
                            <RefreshCw className="mr-1 h-3.5 w-3.5" />
                            Renew
                          </Button>
                          {membership.sharedRunId && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => openTopup(membership)}
                            >
                              <Plus className="mr-1 h-3.5 w-3.5" />
                              Top up
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => cancelMembership(membership)}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {hasMembershipModule &&
                  canAccess(permissions, "membership", "read") && (
                    <Link
                      href="/business/membership"
                      className="inline-block text-xs font-medium text-orange-600 underline-offset-2 hover:underline"
                    >
                      Manage plans and memberships
                    </Link>
                  )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Not a member yet.
              </p>
            )}

            {/* Wallet */}
            <h3 className="mt-6 flex items-center gap-2 text-sm font-bold">
              <Wallet className="h-4 w-4" /> Wallet history
            </h3>
            {detail.walletTransactions.length ? (
              <div className="mt-2 divide-y rounded-xl border">
                {detail.walletTransactions.map((txn, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 text-sm"
                  >
                    <span className="truncate pr-2 text-muted-foreground">
                      {txn.reason || txn.type}
                    </span>
                    <span
                      className={`font-semibold ${
                        txn.type === "credit" ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {txn.type === "credit" ? "+" : "−"}
                      {inr(txn.amount)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No wallet activity.
              </p>
            )}
          </Card>
        </div>
      )}

      {/* Top-up dialog — shared runs only, the engine rejects the rest */}
      {topup && detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md p-6">
            <h2 className="text-lg font-bold">Top up membership</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add credit to {topup.planName} for{" "}
              {detail.customer.name || detail.customer.phone}. Currently{" "}
              {inr(topup.remaining)} left.
            </p>
            <form onSubmit={saveTopup} className="mt-4 space-y-4">
              <div>
                <Label>Amount *</Label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="500"
                  required
                />
              </div>
              <div>
                <Label>Paid via</Label>
                <select
                  value={topupPayment}
                  onChange={(e) => setTopupPayment(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="manual">Cash / manual</option>
                  <option value="wallet">
                    Customer wallet ({inr(detail.customer.walletBalance)})
                  </option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTopup(null)}
                  disabled={membershipBusy === topup.id}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={membershipBusy === topup.id}
                >
                  {membershipBusy === topup.id ? "Adding..." : "Add credit"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
