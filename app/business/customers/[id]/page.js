"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  Trash2,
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

function makeRequestKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "-";

const statusOf = (membership) =>
  membership.effectiveStatus || membership.status || "active";

const orderStatusTone = (status) => {
  const value = String(status || "").toLowerCase();

  if (["completed", "delivered", "paid"].includes(value))
    return "bg-success-surface text-success-foreground";
  if (["cancelled", "canceled", "refunded", "failed"].includes(value))
    return "bg-danger-surface text-danger-foreground";
  if (["pending", "confirmed", "preparing", "out-for-delivery"].includes(value))
    return "bg-warning-surface text-warning-foreground";
  return "bg-muted text-muted-foreground";
};

function Metric({ label, value, icon: Icon, tone = "text-foreground" }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-none sm:p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className={`mt-2 truncate text-xl font-bold tracking-tight ${tone}`}>
        {value}
      </p>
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
  const membershipBusyRef = useRef(false);
  const renewalKeyRef = useRef("");
  const [topup, setTopup] = useState(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPayment, setTopupPayment] = useState("manual");
  const [pendingCancel, setPendingCancel] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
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

  function startEditing() {
    setForm({
      name: customer.name || "",
      phone: customer.phone || "",
      email: customer.email || "",
    });
    setEditing(true);
  }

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
    if (membershipBusyRef.current) return false;

    membershipBusyRef.current = true;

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
      if (payload.success === false) {
        throw new Error(
          payload.failures?.[0]?.error || "Membership action failed",
        );
      }
      toast.success(message);
      await load();
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      membershipBusyRef.current = false;
    }
  }

  async function renewMembership(membership) {
    if (membershipBusyRef.current) return;

    const idempotencyKey = renewalKeyRef.current || makeRequestKey();

    renewalKeyRef.current = idempotencyKey;
    setMembershipBusy(membership.id);
    const succeeded = await membershipPost(
      {
        action: "enroll",
        planId: membership.planId,
        customerIds: [customer.id],
        paymentType: "manual",
        idempotencyKey,
      },
      "Membership renewed",
    );
    if (succeeded) renewalKeyRef.current = "";
    setMembershipBusy("");
  }

  function cancelMembership(membership) {
    setPendingCancel(membership);
  }

  function deleteMembership(membership) {
    setPendingDelete(membership);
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

  async function confirmDeleteMembership() {
    const membership = pendingDelete;
    if (!membership) return;
    setMembershipBusy(membership.id);
    await membershipPost(
      { action: "delete-membership", membershipId: membership.id },
      "Duplicate membership deleted",
    );
    setMembershipBusy("");
    setPendingDelete(null);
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
  const memberships = detail.memberships || [];
  const activeMemberships = memberships.filter(
    (membership) => statusOf(membership) !== "cancelled",
  );
  const cancelledMemberships = memberships.filter(
    (membership) => statusOf(membership) === "cancelled",
  );
  const activeMembership = activeMemberships.find(
    (membership) => statusOf(membership) === "active",
  );
  const initials = (customer.name || customer.phone || "?")
    .slice(0, 1)
    .toUpperCase();
  const phone = normalizePhone(customer.phone) || "";

  return (
    <div className="w-full min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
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

      <Card className="border-border shadow-none">
        {editing ? (
          <div className="p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-primary-foreground sm:h-14 sm:w-14 sm:text-xl">
                {initials}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold text-foreground">
                  {customer.name || "Unnamed customer"}
                </h1>
                <p className="text-sm text-muted-foreground">Edit profile</p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <Label>Name</Label>
                <Input
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Name"
                />
              </div>
              <div>
                <Label>Phone</Label>
                <PhoneInput
                  value={form.phone}
                  onChange={(value) => setForm({ ...form, phone: value })}
                />
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  placeholder="Email"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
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
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-primary-foreground sm:h-14 sm:w-14 sm:text-xl">
                {initials}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {customer.name || "Unnamed customer"}
                </h1>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{customer.phone}</span>
                  </span>
                  {customer.email && (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{customer.email}</span>
                    </span>
                  )}
                </div>
                {activeMembership && (
                  <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-success-surface px-2.5 py-1 text-xs font-semibold text-success-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {activeMembership.planName} member · valid until{" "}
                      {date(activeMembership.expiresAt)}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-2">
                <Button asChild size="sm" className="h-10 flex-1 sm:h-9">
                  <a href={`tel:${phone}`}>
                    <Phone className="mr-1.5 h-3.5 w-3.5" />
                    Call
                  </a>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-10 flex-1 sm:h-9"
                >
                  <a
                    href={`https://web.whatsapp.com/send?phone=${phone.replace(/\D/g, "")}`}
                    rel="noopener noreferrer"
                  >
                    WhatsApp
                  </a>
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 sm:h-9"
                  onClick={startEditing}
                >
                  <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={`h-10 sm:h-9 ${customer.isActive === false ? "text-success" : "text-danger"}`}
                  onClick={toggleActive}
                >
                  {customer.isActive === false ? "Activate" : "Deactivate"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      <section className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 xl:grid-cols-4">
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

      <section className="mt-4 grid gap-4 sm:mt-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,.85fr)]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <Card className="border-border p-4 shadow-none sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-foreground">Memberships</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Plan benefits and membership credit.
                </p>
              </div>
              <Link
                href="/business/membership"
                className="shrink-0 text-sm font-medium text-primary hover:underline"
              >
                Manage plans
              </Link>
            </div>
            <div className="mt-4 divide-y border-t border-border">
              {activeMemberships.map((membership) => (
                <MembershipDetail
                  key={membership.id}
                  membership={membership}
                  busy={membershipBusy === membership.id}
                  customerId={id}
                  onOpen={() =>
                    router.push(`/business/membership?membershipId=${membership.id}`)
                  }
                  onRenew={() => renewMembership(membership)}
                  onTopup={() => openTopup(membership)}
                  onCancel={() => cancelMembership(membership)}
                  onDelete={() => deleteMembership(membership)}
                />
              ))}
              {cancelledMemberships.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setShowCancelledMemberships((value) => !value)
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-muted px-3 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    <span>
                      Cancelled memberships ({cancelledMemberships.length})
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform ${showCancelledMemberships ? "rotate-180" : ""}`}
                    />
                  </button>
                  {showCancelledMemberships && (
                    <div className="mt-2 space-y-2">
                      {cancelledMemberships.map((membership) => (
                        <div key={membership.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCancelledMembershipId((value) =>
                                value === membership.id ? null : membership.id,
                              )
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5 text-left text-xs hover:bg-muted"
                          >
                            <span className="min-w-0 truncate">
                              <b>{membership.planName}</b>
                              <span className="ml-2 text-muted-foreground">
                                Cancelled · {date(membership.expiresAt)}
                              </span>
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 transition-transform ${expandedCancelledMembershipId === membership.id ? "rotate-180" : ""}`}
                            />
                          </button>
                          {expandedCancelledMembershipId === membership.id && (
                            <div className="mt-2">
                              <MembershipDetail
                                membership={membership}
                                busy={false}
                                customerId={id}
                                onOpen={() =>
                                  router.push(
                                    `/business/membership?membershipId=${membership.id}`,
                                  )
                                }
                                showActions={false}
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!memberships.length && (
                <Empty text="This customer has no memberships yet." />
              )}
            </div>
          </Card>

          <Card className="border-border p-4 shadow-none sm:p-5">
            <div>
              <h2 className="font-semibold text-foreground">Recent orders</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Items, payment and status for the latest 25 orders.
              </p>
            </div>
            {detail.orders?.length ? (
              <div className="mt-3 divide-y border-t border-border">
                {detail.orders.map((order) => {
                  const items = Array.isArray(order.items) ? order.items : [];

                  return (
                    <Link
                      key={order.id}
                      href={withReturnTo(
                        `/business/orders?view=pos&orderId=${encodeURIComponent(order.id)}`,
                        `/business/customers/${encodeURIComponent(id)}`,
                      )}
                      className="block py-3.5 transition hover:bg-muted"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              #{String(order.id).slice(0, 8)}
                            </p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${orderStatusTone(order.status)}`}
                            >
                              {order.status || "pending"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            <span className="capitalize">
                              {order.mode || "order"}
                            </span>{" "}
                            · {date(order.createdAt)}
                            {order.scheduledAt &&
                              ` · Scheduled ${date(order.scheduledAt)}`}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-bold text-foreground">
                          {inr(order.total)}
                        </p>
                      </div>

                      {items.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                          {items.slice(0, 4).map((item, index) => (
                            <span
                              key={`${item.name || "item"}-${index}`}
                              className="text-xs text-muted-foreground"
                            >
                              <b className="font-semibold text-foreground">
                                {item.qty || 1}×
                              </b>{" "}
                              {item.name || "Item"}{" "}
                              <span className="text-muted-foreground/70">
                                ({inr((item.unitPrice || 0) * (item.qty || 1))})
                              </span>
                            </span>
                          ))}
                          {items.length > 4 && (
                            <span className="text-xs font-medium text-muted-foreground">
                              +{items.length - 4} more
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>
                          Payment:{" "}
                          <b className="font-semibold capitalize text-foreground">
                            {order.paymentType || "—"}
                          </b>
                          {order.paymentStatus && ` · ${order.paymentStatus}`}
                        </span>
                        <span>
                          Subtotal {inr(order.subtotal)}
                          {Number(order.deliveryFee) > 0 &&
                            ` + ${inr(order.deliveryFee)} delivery`}
                        </span>
                        {order.notes && (
                          <span className="min-w-0 truncate" title={order.notes}>
                            Note: {order.notes}
                          </span>
                        )}
                        <span className="ml-auto font-semibold text-primary">
                          View details →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Empty text="No orders have been placed yet." />
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-5">
          <Card className="border-border p-4 shadow-none sm:p-5">
            <h2 className="font-semibold text-foreground">Wallet history</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Latest account adjustments.
            </p>
            {detail.walletTransactions?.length ? (
              <div className="mt-3 divide-y border-t border-border">
                {detail.walletTransactions.map((txn, index) => (
                  <div
                    key={`${txn.createdAt || index}-${index}`}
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

          <Card className="border-border p-4 shadow-none sm:p-5">
            <h2 className="font-semibold text-foreground">Customer profile</h2>
            <div className="mt-3 space-y-3 border-t border-border pt-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Joined</span>
                <span className="font-medium">{date(customer.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Source</span>
                <span className="font-medium capitalize">
                  {customer.source || "-"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Last seen</span>
                <span className="font-medium">{date(customer.lastSeenAt)}</span>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {topup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md p-5 shadow-none sm:p-6">
            <h2 className="text-lg font-bold">Top up membership</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add credit to {topup.planName}. Current credit:{" "}
              {inr(topup.remaining)}.
            </p>
            <form onSubmit={saveTopup} className="mt-4 space-y-4">
              <div>
                <Label>Amount</Label>
                <Input
                  type="number"
                  min="1"
                  value={topupAmount}
                  onChange={(event) => setTopupAmount(event.target.value)}
                  placeholder="Amount"
                  autoFocus
                />
              </div>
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
              <div className="flex flex-wrap justify-end gap-2">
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
          <Card className="w-full max-w-md p-5 shadow-none sm:p-6">
            <h2 className="text-lg font-bold">Cancel membership?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Unused credit on {pendingCancel.planName} will be lost. This
              cannot be undone.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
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

      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md p-5 shadow-none sm:p-6">
            <h2 className="text-lg font-bold">Delete membership?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This removes the unused or duplicate {pendingDelete.planName}{" "}
              membership. Wallet payment and wallet credit for it will be
              reversed. Memberships linked to an order cannot be deleted.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setPendingDelete(null)}
              >
                Keep membership
              </Button>
              <Button
                variant="destructive"
                disabled={membershipBusy === pendingDelete.id}
                onClick={confirmDeleteMembership}
              >
                {membershipBusy === pendingDelete.id
                  ? "Deleting..."
                  : "Delete membership"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
      <UserRound className="h-5 w-5 text-muted-foreground/40" />
      {text}
    </div>
  );
}

function MembershipDetail({
  membership: m,
  busy,
  customerId,
  onOpen,
  onRenew,
  onTopup,
  onCancel,
  onDelete,
  showActions = true,
}) {
  const status = statusOf(m);
  const active = status === "active";
  const paid = Number(m.amountPaid || m.pricePaid || 0);
  const used = Number(m.discountReceived || 0);
  const remaining = Number(m.remaining || 0);
  const topupAvailable = Number(m.topupAvailable || 0);
  const tiles = [
    ["Member since", date(m.startedAt)],
    ["Valid till", date(m.expiresAt)],
    ["Paid", inr(paid)],
    ["Discount", m.discountPercent ? `${m.discountPercent}% off` : "-"],
    ["Credit left", inr(remaining)],
    ["Amount deducted", inr(used)],
    ["Discount applied", inr(m.discountSaved)],
    ["Spent via membership", inr(m.totalSpend)],
    [
      "Uses",
      `${m.usesCount || 0}${m.maxUsesPerMembership ? `/${m.maxUsesPerMembership}` : ""}`,
    ],
    ["Wallet credit", `${inr(m.walletCredit)} included`],
    ["Paid via", m.paymentType || "-"],
  ];

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen();
        }
      }}
      className={`cursor-pointer py-4 transition-colors hover:bg-muted/50 first:pt-0 last:pb-0 ${active ? "bg-success-surface" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <b className="min-w-0 truncate text-sm">{m.planName}</b>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${active ? "bg-success-surface text-success-foreground" : "bg-muted text-muted-foreground"}`}
        >
          {status}
        </span>
        {m.sharedRunId && (
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">
            Share · {inr(remaining)} left
          </span>
        )}
        {m.groupName && (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {m.groupName}
          </span>
        )}
      </div>

      {m.lastUsage?.orderId ? (
        <div
          className="mt-2 flex flex-wrap items-center gap-1 text-xs text-violet-700"
          onClick={(event) => event.stopPropagation()}
        >
          <span>Used in</span>
          <Link
            href={withReturnTo(
              `/business/orders?view=pos&orderId=${encodeURIComponent(m.lastUsage.orderId)}`,
              `/business/customers/${customerId}`,
            )}
            className="font-semibold underline underline-offset-2"
            title="Open the order where this membership was used"
          >
            Order #{String(m.lastUsage.orderId).slice(-8)}
          </Link>
          <span className="text-muted-foreground">
            · {date(m.lastUsage.createdAt)} · {inr(m.lastUsage.discountAmount)} saved
          </span>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          Not used in any order yet
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
        {tiles.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <p
              className="truncate text-[10px] uppercase tracking-wide text-muted-foreground"
              title={label}
            >
              {label}
            </p>
            <p
              className="mt-0.5 truncate text-xs font-semibold text-foreground"
              title={value}
            >
              {value}
            </p>
          </div>
        ))}
      </div>

      {paid > 0 && (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, (used / paid) * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {inr(used)} of {inr(paid)} membership credit used
          </p>
        </div>
      )}

      {active && showActions && (
        <div
          className="mt-3 flex flex-wrap gap-2"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onRenew}
          >
            <RefreshCw className="mr-1 h-3.5 w-3.5" />
            Renew
          </Button>
          {m.sharedRunId && topupAvailable > 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onTopup}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Top up
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
          {Number(m.usesCount || 0) === 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onDelete}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              Delete duplicate
            </Button>
          )}
        </div>
      )}
      {active && showActions && m.sharedRunId && topupAvailable <= 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          This shared plan is fully funded; no top up is available.
        </p>
      )}
    </div>
  );
}
