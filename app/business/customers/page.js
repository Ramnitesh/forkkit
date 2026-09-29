"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Contact,
  Loader2,
  Search,
  Plus,
  Crown,
  Wallet,
  ShoppingBag,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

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

export default function BusinessCustomersPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);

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
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {customer.phone} · last seen{" "}
                  {formatDate(customer.lastSeenAt || customer.createdAt)}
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
              <div className="mt-2 space-y-2">
                {detail.memberships.map((membership) => (
                  <div
                    key={membership.id}
                    className="flex items-center justify-between rounded-xl border p-3 text-sm"
                  >
                    <span className="font-semibold">
                      {membership.planName}
                      <span className="ml-2 text-xs capitalize text-muted-foreground">
                        {membership.status}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      till {formatDate(membership.expiresAt)}
                    </span>
                  </div>
                ))}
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
    </div>
  );
}
