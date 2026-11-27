"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  CreditCard,
  Edit3,
  Loader2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  ShoppingBag,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { normalizePhone } from "@/lib/phone";
import { withReturnTo } from "@/lib/invoice-share";
import { goBackInApp } from "@/lib/navigation";

const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "-";

function Metric({ label, value, icon: Icon, tone = "text-foreground" }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-none">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className={`mt-2 text-xl font-bold tracking-tight ${tone}`}>{value}</p>
    </div>
  );
}

export default function CustomerDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [membershipBusy, setMembershipBusy] = useState("");
  const [topup, setTopup] = useState(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPayment, setTopupPayment] = useState("manual");
  const [pendingCancel, setPendingCancel] = useState(null);
  const [showCancelledMemberships, setShowCancelledMemberships] =
    useState(false);
  const [expandedCancelledMembershipId, setExpandedCancelledMembershipId] =
    useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch(`/api/business/customers/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to load customer");
      setDetail(payload);
      setForm({
        name: payload.customer.name || "",
        phone: payload.customer.phone || "",
        email: payload.customer.email || "",
      });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) load();
  }, [id, load]);

  async function save() {
    const phone = normalizePhone(form.phone);
    if (!form.name.trim() || !phone) {
      toast.error("Enter a name and valid mobile number");
      return;
    }
    setSaving(true);
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch(`/api/business/customers/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          phone,
          email: form.email.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to save customer");
      toast.success("Customer updated");
      setEditing(false);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive() {
    try {
      const token = localStorage.getItem("indocia-token");
      const next = customer.isActive === false;
      const res = await fetch(`/api/business/customers/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: next }),
      });
      const payload = await res.json();
      if (!res.ok)
        throw new Error(payload.error || "Unable to update customer");
      toast.success(next ? "Customer activated" : "Customer deactivated");
      await load();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function membershipPost(body, message) {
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
      if (!res.ok) throw new Error(payload.error || "Membership action failed");
      toast.success(message);
      await load();
      return true;
    } catch (error) {
      toast.error(error.message);
    }
    return false;
  }

  async function renewMembership(membership) {
    setMembershipBusy(membership.id);
    await membershipPost(
      {
        action: "enroll",
        planId: membership.planId,
        customerIds: [customer.id],
        paymentType: "manual",
      },
      "Membership renewed",
    );
    setMembershipBusy("");
  }

  async function cancelMembership(membership) {
    setPendingCancel(membership);
  }

  function openTopup(membership) {
    setTopup(membership);
    setTopupAmount("");
    setTopupPayment("manual");
  }

  async function confirmCancelMembership() {
    const membership = pendingCancel;
    if (!membership) return;
    setMembershipBusy(membership.id);
    await membershipPost(
      { action: "cancel", membershipId: membership.id },
      "Membership cancelled",
    );
    setMembershipBusy("");
    setPendingCancel(null);
  }

  async function saveTopup(event) {
    event.preventDefault();
    const amount = Number(topupAmount || 0);
    if (!topup || amount <= 0)
      return toast.error("Enter a valid top-up amount");
    setMembershipBusy(topup.id);
    const succeeded = await membershipPost(
      {
        action: "add-contribution",
        membershipId: topup.id,
        amount,
        paymentType: topupPayment,
      },
      "Membership credit added",
    );
    setMembershipBusy("");
    if (succeeded) setTopup(null);
  }

  if (loading)
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (!detail)
    return (
      <div className="p-6">
        <Button
          variant="outline"
          onClick={() => goBackInApp("/business/customers")}
        >
          Back to customers
        </Button>
      </div>
    );
  const customer = detail.customer;
  const activeMembership = detail.memberships?.find(
    (m) => (m.effectiveStatus || m.status) === "active",
  );
  const initials = (customer.name || customer.phone || "?")
    .slice(0, 1)
    .toUpperCase();

  return (
    <main className="w-full bg-muted px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            href="/business/customers"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Customers
          </Link>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${customer.isActive === false ? "bg-danger-surface text-danger-foreground" : "bg-success-surface text-success-foreground"}`}
          >
            {customer.isActive === false ? "Inactive" : "Active"}
          </span>
        </div>

        <Card className="overflow-hidden border-border shadow-none">
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-none">
                {initials}
              </div>
              <div className="min-w-0">
                {editing ? (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="Name"
                    />
                    <PhoneInput
                      value={form.phone}
                      onChange={(phone) => setForm({ ...form, phone })}
                    />
                    <Input
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="Email"
                    />
                  </div>
                ) : (
                  <>
                    <h1 className="truncate text-2xl font-bold tracking-tight text-foreground">
                      {customer.name || "Unnamed customer"}
                    </h1>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" />
                        {customer.phone}
                      </span>
                      {customer.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" />
                          {customer.email}
                        </span>
                      )}
                    </div>
                  </>
                )}
                {activeMembership && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                    {activeMembership.planName} member · valid until{" "}
                    {date(activeMembership.expiresAt)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!editing && (
                <>
                  <Button asChild variant="outline" size="sm">
                    <a href={`tel:${normalizePhone(customer.phone)}`}>
                      <Phone className="mr-1.5 h-3.5 w-3.5" />
                      Call
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`https://web.whatsapp.com/send?phone=${String(normalizePhone(customer.phone) || "").replace(/\D/g, "")}`}
                      rel="noopener noreferrer"
                    >
                      WhatsApp
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(true)}
                  >
                    <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className={
                      customer.isActive === false
                        ? "text-success"
                        : "text-danger"
                    }
                    onClick={toggleActive}
                  >
                    {customer.isActive === false ? "Activate" : "Deactivate"}
                  </Button>
                </>
              )}
              {editing && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(false);
                      setForm({
                        name: customer.name || "",
                        phone: customer.phone || "",
                        email: customer.email || "",
                      });
                    }}
                  >
                    Cancel
                  </Button>
                  <Button size="sm" onClick={save} disabled={saving}>
                    {saving && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    Save changes
                  </Button>
                </>
              )}
            </div>
          </div>
        </Card>

        <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Lifetime spend"
            value={inr(customer.lifetimeSpend)}
            icon={CircleDollarSign}
          />
          <Metric
            label="Wallet balance"
            value={inr(customer.walletBalance)}
            icon={Wallet}
            tone="text-success"
          />
          <Metric
            label="Reward points"
            value={Number(customer.points || 0).toLocaleString("en-IN")}
            icon={CreditCard}
          />
          <Metric
            label="Orders placed"
            value={detail.orders?.length || 0}
            icon={ShoppingBag}
          />
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.85fr)]">
          <div className="space-y-5">
            <Card className="membership-panel p-5 sm:p-6">
              <style>{`.membership-panel > .mt-4, .membership-panel > .mt-5 { display: none; }`}</style>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-foreground">Memberships</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Plan benefits and membership credit.
                  </p>
                </div>
                <Link
                  href="/business/membership"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Manage plans
                </Link>
              </div>
              <div className="membership-new mt-3 space-y-3">
                {detail.memberships
                  ?.filter(
                    (m) => (m.effectiveStatus || m.status) !== "cancelled",
                  )
                  .map((m) => (
                    <MembershipDetail
                      key={m.id}
                      membership={m}
                      busy={membershipBusy === m.id}
                      onOpen={() =>
                        router.push(`/business/membership?membershipId=${m.id}`)
                      }
                      onRenew={() => renewMembership(m)}
                      onTopup={() => openTopup(m)}
                      onCancel={() => cancelMembership(m)}
                    />
                  ))}
                {detail.memberships?.filter(
                  (m) => (m.effectiveStatus || m.status) === "cancelled",
                ).length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setShowCancelledMemberships((value) => !value)
                      }
                      className="flex w-full items-center justify-between rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      Cancelled memberships (
                      {
                        detail.memberships.filter(
                          (m) =>
                            (m.effectiveStatus || m.status) === "cancelled",
                        ).length
                      }
                      )
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${showCancelledMemberships ? "rotate-180" : ""}`}
                      />
                    </button>
                    {showCancelledMemberships && (
                      <div className="space-y-2">
                        {detail.memberships
                          .filter(
                            (m) =>
                              (m.effectiveStatus || m.status) === "cancelled",
                          )
                          .map((m) => (
                            <div key={m.id}>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCancelledMembershipId((value) =>
                                    value === m.id ? null : m.id,
                                  )
                                }
                                className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-left text-xs hover:bg-muted"
                              >
                                <span>
                                  <b>{m.planName}</b>
                                  <span className="ml-2 text-muted-foreground">
                                    Cancelled · {date(m.expiresAt)}
                                  </span>
                                </span>
                                <ChevronDown
                                  className={`h-4 w-4 transition-transform ${expandedCancelledMembershipId === m.id ? "rotate-180" : ""}`}
                                />
                              </button>
                              {expandedCancelledMembershipId === m.id && (
                                <div className="mt-2">
                                  <MembershipDetail
                                    membership={m}
                                    busy={false}
                                    onOpen={() =>
                                      router.push(
                                        `/business/membership?membershipId=${m.id}`,
                                      )
                                    }
                                    onRenew={() => {}}
                                    onTopup={() => {}}
                                    onCancel={() => {}}
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </>
                )}
              </div>
              {detail.memberships
                ?.filter((m) => (m.effectiveStatus || m.status) === "active")
                .map((m) => (
                  <div key={`actions-${m.id}`} className="mt-4 border-b pb-4">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={membershipBusy === m.id}
                        onClick={() => renewMembership(m)}
                      >
                        <RefreshCw className="mr-1 h-3.5 w-3.5" />
                        Renew {m.planName}
                      </Button>
                      {m.sharedRunId && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={membershipBusy === m.id}
                          onClick={() => openTopup(m)}
                        >
                          <Plus className="mr-1 h-3.5 w-3.5" />
                          Top up
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={membershipBusy === m.id}
                        onClick={() => cancelMembership(m)}
                      >
                        Cancel
                      </Button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-muted-foreground">Payment</span>
                        <p className="font-medium capitalize">
                          {m.paymentType || "-"}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">
                          Discount used
                        </span>
                        <p className="font-medium">{inr(m.discountReceived)}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">
                          Wallet credit
                        </span>
                        <p className="font-medium">
                          {m.walletCredit ? inr(m.walletCredit) : "-"}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">
                          Total spend
                        </span>
                        <p className="font-medium">{inr(m.totalSpend)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              {detail.memberships?.length ? (
                <div className="mt-5 space-y-3">
                  {detail.memberships.map((m) => {
                    const status = m.effectiveStatus || m.status;
                    const paid = Number(m.amountPaid || m.pricePaid || 0);
                    const remaining = Number(m.remaining || 0);
                    return (
                      <div
                        key={m.id}
                        className={`rounded-2xl border p-4 ${status === "active" ? "border-primary/20 bg-primary/5" : "border-border"}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold">{m.planName}</h3>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${status === "active" ? "bg-success-surface text-success-foreground" : "bg-muted text-muted-foreground"}`}
                              >
                                {status}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Member since {date(m.startedAt)} · valid until{" "}
                              {date(m.expiresAt)}
                            </p>
                          </div>
                          <span className="text-sm font-semibold">
                            {m.discountPercent
                              ? `${m.discountPercent}% off`
                              : ""}
                          </span>
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                          <div className="rounded-xl bg-card/80 p-2.5">
                            <p className="text-[10px] uppercase text-muted-foreground">
                              Paid
                            </p>
                            <p className="mt-1 font-semibold">{inr(paid)}</p>
                          </div>
                          <div className="rounded-xl bg-card/80 p-2.5">
                            <p className="text-[10px] uppercase text-muted-foreground">
                              Credit left
                            </p>
                            <p className="mt-1 font-semibold">
                              {inr(remaining)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-card/80 p-2.5">
                            <p className="text-[10px] uppercase text-muted-foreground">
                              Uses
                            </p>
                            <p className="mt-1 font-semibold">
                              {m.usesCount || 0}
                              {m.maxUsesPerMembership
                                ? `/${m.maxUsesPerMembership}`
                                : ""}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <Empty text="This customer has no memberships yet." />
              )}
            </Card>
            <Card className="p-5 sm:p-6">
              <h2 className="font-semibold text-foreground">Recent orders</h2>
              {detail.orders?.length ? (
                <div className="mt-4 divide-y">
                  {detail.orders.map((order) => (
                    <Link
                      key={order.id}
                      href={withReturnTo(
                        `/business/orders?view=pos&orderId=${encodeURIComponent(order.id)}`,
                        `/business/customers/${encodeURIComponent(id)}`,
                      )}
                      className="flex items-center justify-between gap-3 py-3 transition hover:bg-muted"
                    >
                      <div>
                        <p className="text-sm font-medium capitalize">
                          {order.mode || "Order"}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {date(order.createdAt)} ·{" "}
                          <span className="capitalize">{order.status}</span>
                        </p>
                      </div>
                      <p className="text-sm font-semibold">
                        {inr(order.total)}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : (
                <Empty text="No orders have been placed yet." />
              )}
            </Card>
          </div>
          <div className="space-y-5">
            <Card className="p-5">
              <h2 className="font-semibold text-foreground">Wallet history</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Latest account adjustments.
              </p>
              {detail.walletTransactions?.length ? (
                <div className="mt-4 divide-y">
                  {detail.walletTransactions.map((txn, i) => (
                    <div
                      key={`${txn.createdAt || i}-${i}`}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {txn.reason || txn.type}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {date(txn.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-semibold ${txn.type === "credit" ? "text-success" : "text-danger"}`}
                      >
                        {txn.type === "credit" ? "+" : "−"}
                        {inr(txn.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty text="No wallet activity yet." />
              )}
            </Card>
            <Card className="p-5">
              <h2 className="font-semibold text-foreground">Customer profile</h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Joined</span>
                  <span className="font-medium">
                    {date(customer.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Source</span>
                  <span className="capitalize font-medium">
                    {customer.source || "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Last seen</span>
                  <span className="font-medium">
                    {date(customer.lastSeenAt)}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </section>
        {topup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <Card className="w-full max-w-md p-6">
              <h2 className="text-lg font-bold">Top up membership</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Add credit to {topup.planName}. Current credit:{" "}
                {inr(topup.remaining)}.
              </p>
              <form onSubmit={saveTopup} className="mt-4 space-y-4">
                <Input
                  type="number"
                  min="1"
                  value={topupAmount}
                  onChange={(event) => setTopupAmount(event.target.value)}
                  placeholder="Amount"
                  autoFocus
                />
                <div>
                  <p className="mb-2 text-sm font-medium">Payment</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={
                        topupPayment === "manual" ? "default" : "outline"
                      }
                      onClick={() => setTopupPayment("manual")}
                    >
                      Cash / UPI
                    </Button>
                    <Button
                      type="button"
                      variant={
                        topupPayment === "wallet" ? "default" : "outline"
                      }
                      onClick={() => setTopupPayment("wallet")}
                    >
                      From wallet
                    </Button>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTopup(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={membershipBusy === topup.id}>
                    {membershipBusy === topup.id ? "Adding..." : "Add credit"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}
        {pendingCancel && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <Card className="w-full max-w-md p-6">
              <h2 className="text-lg font-bold">Cancel membership?</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Unused credit on {pendingCancel.planName} will be lost. This
                cannot be undone.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setPendingCancel(null)}
                >
                  Keep membership
                </Button>
                <Button
                  variant="destructive"
                  disabled={membershipBusy === pendingCancel.id}
                  onClick={confirmCancelMembership}
                >
                  {membershipBusy === pendingCancel.id
                    ? "Cancelling..."
                    : "Cancel membership"}
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
      <style>{`.membership-new > button { border-color: hsl(var(--danger)); background: hsl(var(--danger-surface)); padding: .75rem; } .membership-new > button:hover { background: hsl(var(--danger)); } .membership-new > button + div { border: 1px solid hsl(var(--danger)); border-top: 0; border-radius: 0 0 .75rem .75rem; margin-top: -0.5rem; padding: .75rem; background: hsl(var(--card)); }`}</style>
    </main>
  );
}

function Empty({ text }) {
  return (
    <div className="mt-4 rounded-xl bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
      <UserRound className="mx-auto mb-2 h-5 w-5 text-muted-foreground/40" />
      {text}
    </div>
  );
}

function MembershipDetail({
  membership: m,
  busy,
  onOpen,
  onRenew,
  onTopup,
  onCancel,
}) {
  const status = m.effectiveStatus || m.status || "active";
  const active = status === "active";
  const paid = Number(m.amountPaid || m.pricePaid || 0);
  const used = Number(m.discountReceived || 0);
  const tiles = [
    ["Member since", date(m.startedAt)],
    ["Valid till", date(m.expiresAt)],
    ["Paid", inr(paid)],
    ["Discount", m.discountPercent ? `${m.discountPercent}% off` : "-"],
    ["Credit left", inr(m.remaining)],
    ["Amount deducted", inr(m.discountReceived)],
    ["Discount applied", inr(m.discountSaved)],
    ["Spent via membership", inr(m.totalSpend)],
    [
      "Uses",
      `${m.usesCount || 0}${m.maxUsesPerMembership ? `/${m.maxUsesPerMembership}` : ""}`,
    ],
    ["Wallet credit", `${inr(m.walletCredit)} included`],
    ["Paid via", m.paymentType || "-"],
  ];
  const topupAvailable = Number(m.topupAvailable || 0);
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen();
      }}
      className={`cursor-pointer rounded-lg border p-2 text-sm transition hover:shadow-none ${active ? "border-primary/20 bg-primary/5" : "border-border bg-card"}`}
    >
      <div className="flex flex-wrap items-center gap-1">
        <b className="text-xs">{m.planName}</b>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold capitalize ${active ? "bg-success-surface text-success-foreground" : "bg-danger-surface text-danger-foreground"}`}
        >
          {status}
        </span>
        {m.sharedRunId && (
          <span className="rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-bold text-accent-foreground">
            Share · {inr(m.remaining)} left
          </span>
        )}
        {m.groupName && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9px]">
            {m.groupName}
          </span>
        )}
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded bg-card/80 px-1.5 py-1">
            <p
              className="truncate text-[7px] uppercase tracking-wide text-muted-foreground"
              title={label}
            >
              {label}
            </p>
            <p
              className="mt-0.5 truncate text-[10px] font-semibold"
              title={value}
            >
              {value}
            </p>
          </div>
        ))}
      </div>
      {paid > 0 && (
        <>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, (used / paid) * 100)}%` }}
            />
          </div>
          <p className="mt-0.5 text-[9px] text-muted-foreground">
            {inr(used)} of {inr(paid)} membership credit used
          </p>
        </>
      )}
      {active && (
        <div
          className="mt-1.5 flex flex-wrap gap-1"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            size="sm"
            variant="outline"
            className="h-6 px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            disabled={busy}
            onClick={onRenew}
          >
            <RefreshCw className="mr-1 h-3 w-3" />
            Renew
          </Button>
          {m.sharedRunId && topupAvailable > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              disabled={busy}
              onClick={onTopup}
            >
              <Plus className="mr-1 h-3 w-3" />
              Top up
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-6 px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      )}
      {m.sharedRunId && topupAvailable <= 0 && (
        <p className="mt-1.5 text-[9px] text-muted-foreground">
          This shared plan is fully funded; no top up is available.
        </p>
      )}
    </div>
  );
}
