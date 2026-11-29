"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Contact,
  CreditCard,
  Crown,
  Download,
  Loader2,
  Plus,
  Search,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { FilterButton } from "@/components/business/filter-button";
import { ProfileCircle } from "@/components/business/ProfileCircle";
import StatCard from "@/components/business/stat-card";
import { canAccess } from "@/lib/permissions";
import { useTenantStore } from "@/lib/tenant-store";
import { normalizePhone } from "@/lib/phone";

const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const SOURCE_STYLES = {
  order: "bg-primary/10 text-primary",
  booking: "bg-info-surface text-info-foreground",
  signup: "bg-success-surface text-success-foreground",
  walkin: "bg-muted text-muted-foreground",
};

const SOURCE_LABELS = {
  order: "Order",
  booking: "Booking",
  signup: "Signed up",
  walkin: "Added",
};

const FILTER_SELECT =
  "h-10 w-full min-w-0 rounded-lg border border-border bg-muted px-2.5 text-xs font-medium text-foreground shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-11 sm:w-auto sm:text-sm";

const PAGE_SIZES = [10, 25, 50, 100];

function formatDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function BusinessCustomersPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [statusFilter, setStatusFilter] = useState("");
  const [membershipFilter, setMembershipFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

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
  const [topupPayment, setTopupPayment] = useState("manual");

  /* Applying a coupon code on the customer's behalf */
  const [couponCode, setCouponCode] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  /*
   * Both dialog actions (membership renew/cancel, applying a coupon code)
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

  const openAddRef = useRef(() => setShowAdd(true));
  openAddRef.current = () => setShowAdd(true);

  useEffect(() => {
    const action = {
      label: "New Customer",
      onClick: () => openAddRef.current(),
      disabled: loading,
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [loading]);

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

    router.replace(
      query ? `/business/customers?${query}` : "/business/customers",
      { scroll: false },
    );
  }, [wantsAdd, addConsumed, searchParams, router]);

  const customerQuery = useCallback(
    (withPagination = true) => {
      const params = new URLSearchParams({ q: search });

      if (withPagination) {
        params.set("page", String(page));
        params.set("limit", String(pageSize));
      }

      if (statusFilter) params.set("status", statusFilter);

      if (membershipFilter) params.set("membership", membershipFilter);

      if (sourceFilter) params.set("source", sourceFilter);

      return params.toString();
    },
    [search, page, pageSize, statusFilter, membershipFilter, sourceFilter],
  );

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch(`/api/business/customers?${customerQuery()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
      setTotal(Number(payload.total) || 0);
      setTotalPages(Math.max(Number(payload.totalPages) || 1, 1));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [customerQuery]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);

    return () => clearTimeout(timer);
  }, [load, search]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function changePage(nextPage) {
    setPage(Math.max(1, Math.min(nextPage, totalPages)));
  }

  function resetPage(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("");
    setMembershipFilter("");
    setSourceFilter("");
    setPage(1);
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

  async function exportCustomers() {
    let rows = visibleCustomers;

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/customers?${customerQuery(false)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const payload = await res.json();

        if (Array.isArray(payload.customers)) rows = payload.customers;
      }
    } catch {
      rows = visibleCustomers;
    }

    const columns = [
      ["Name", (customer) => customer.name || ""],
      ["Phone", (customer) => customer.phone || ""],
      ["Email", (customer) => customer.email || ""],
      ["Membership", (customer) => customer.membershipName || ""],
      [
        "Last seen",
        (customer) => formatDate(customer.lastSeenAt || customer.createdAt),
      ],
      ["Orders", (customer) => customer.ordersCount || 0],
      ["Lifetime spend", (customer) => customer.lifetimeSpend || 0],
      ["Wallet balance", (customer) => customer.walletBalance || 0],
      ["Points", (customer) => customer.points || 0],
    ];
    const escapeCsv = (value) => `"${String(value).replaceAll('"', '""')}"`;
    const csv = [
      columns.map(([label]) => escapeCsv(label)).join(","),
      ...rows.map((customer) =>
        columns.map(([, value]) => escapeCsv(value(customer))).join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");

    link.href = url;
    link.download = "customers.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const stats = data?.stats || {};
  const visibleCustomers = data?.customers || [];
  const hasFilters = Boolean(
    search || statusFilter || membershipFilter || sourceFilter,
  );
  const activeFilterCount = [
    statusFilter,
    membershipFilter,
    sourceFilter,
  ].filter(Boolean).length;
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="w-full min-w-0">
      {/* Stats */}
      <div className="mb-4 grid grid-cols-3 gap-2 sm:mb-5 sm:gap-3">
        <StatCard icon={UserRound} label="Total" value={stats.total || 0} />
        <StatCard
          icon={Wallet}
          label="Wallets"
          value={stats.walletHolders || 0}
        />
        <StatCard
          icon={Crown}
          label="Gold club"
          value={stats.members || 0}
        />
      </div>

      <div className="mb-4 sm:mb-5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              value={search}
              onChange={resetPage(setSearch)}
              placeholder="Search name, phone or email..."
              aria-label="Search customers"
              className="h-11 border-border bg-muted pl-9 pr-3 text-sm shadow-none placeholder:text-muted-foreground/60 focus-visible:bg-card"
            />
          </div>
          <FilterButton
            open={showFilters}
            onOpenChange={setShowFilters}
            activeCount={activeFilterCount}
          >
            <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">Filters</p>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <X className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>

              <div className="mt-3 space-y-3">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Status
                  </span>
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={resetPage(setStatusFilter)}
                    className={`${FILTER_SELECT} sm:w-full`}
                  >
                    <option value="">All statuses</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Membership
                  </span>
                  <select
                    aria-label="Filter by membership"
                    value={membershipFilter}
                    onChange={resetPage(setMembershipFilter)}
                    className={`${FILTER_SELECT} sm:w-full`}
                  >
                    <option value="">All memberships</option>
                    <option value="member">Members</option>
                    <option value="none">Non-members</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Source
                  </span>
                  <select
                    aria-label="Filter by source"
                    value={sourceFilter}
                    onChange={resetPage(setSourceFilter)}
                    className={`${FILTER_SELECT} sm:w-full`}
                  >
                    <option value="">All sources</option>
                    <option value="order">Orders</option>
                    <option value="booking">Bookings</option>
                    <option value="signup">Signed up</option>
                    <option value="walkin">Added manually</option>
                  </select>
                </label>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Rows per page
                </span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                  className="h-9 w-28 rounded-lg border border-border bg-muted px-2 text-xs font-medium text-foreground"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="button"
                variant="ghost"
                className="mt-4 h-10 w-full bg-rose-600 text-white hover:bg-rose-700 hover:text-white"
                onClick={() => setShowFilters(false)}
              >
                Done
              </Button>
          </FilterButton>

          <Button
            type="button"
            variant="secondary"
            onClick={exportCustomers}
            aria-label="Export customers"
            className="h-11 w-11 shrink-0 gap-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Export</span>
          </Button>
        </div>
      </div>

      {total > 0 && (
        <div className="mb-2 flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <span>
            Showing <b className="font-semibold text-foreground">{from}</b> to{" "}
            <b className="font-semibold text-foreground">{to}</b> of{" "}
            <b className="font-semibold text-foreground">{total}</b> customers
          </span>
          <span className="shrink-0 font-medium text-foreground">
            Page {page} of {totalPages}
          </span>
        </div>
      )}

      {!visibleCustomers.length ? (
        <Card className="p-8 text-center shadow-none sm:p-10">
          <Contact className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-3 font-semibold text-foreground">
            {hasFilters ? "No matching customers" : "No customers yet"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasFilters
              ? "Try a different search or clear the filters."
              : "Customers appear here automatically with their first order or booking."}
          </p>
        </Card>
      ) : (
        <div className="space-y-3 md:space-y-0 md:overflow-hidden md:rounded-xl md:border md:border-border md:bg-card md:shadow-none">
          <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)] gap-4 border-b border-border bg-muted px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground md:grid">
            <span>Customer profile</span>
            <span>Activity &amp; timeline</span>
            <span>Orders &amp; spend</span>
            <span className="text-right">Wallet &amp; loyalty</span>
          </div>

          {visibleCustomers.map((customer) => (
            <div
              key={customer.id}
              role="link"
              tabIndex={0}
              onClick={() => router.push(`/business/customers/${customer.id}`)}
              onKeyDown={(event) => {
                if (
                  event.target === event.currentTarget &&
                  (event.key === "Enter" || event.key === " ")
                ) {
                  event.preventDefault();
                  router.push(`/business/customers/${customer.id}`);
                }
              }}
              className="cursor-pointer rounded-xl border border-border bg-card p-3.5 shadow-none transition-colors hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)] md:items-center md:gap-4 md:rounded-none md:border-x-0 md:border-t-0 md:border-b md:bg-transparent md:p-0 md:px-5 md:py-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <ProfileCircle
                  name={customer.name}
                  phone={customer.phone}
                  className="h-11 w-11 shrink-0 rounded-2xl text-base"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <p className="max-w-full truncate text-sm font-bold text-foreground sm:text-base">
                      {customer.name || "Unnamed"}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${SOURCE_STYLES[customer.source] || SOURCE_STYLES.walkin}`}
                    >
                      {SOURCE_LABELS[customer.source] || "Customer"}
                    </span>
                    {customer.membershipName && (
                      <span className="hidden items-center gap-1 rounded-full border border-success/20 bg-success-surface px-2 py-0.5 text-[10px] font-semibold text-success-foreground md:inline-flex">
                        <Crown className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {customer.membershipName}
                          {customer.membershipExpiresAt &&
                            ` till ${formatDate(customer.membershipExpiresAt)}`}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground sm:text-sm">
                    {customer.phone || "No phone"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 md:hidden">
                    {customer.membershipName && (
                        <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-success/20 bg-success-surface px-2 py-0.5 text-[10px] font-semibold text-success-foreground">
                        <Crown className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {customer.membershipName}
                          {customer.membershipExpiresAt &&
                            ` · till ${formatDate(customer.membershipExpiresAt)}`}
                        </span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Clock3 className="h-3 w-3 shrink-0" />
                      {formatDate(customer.lastSeenAt || customer.createdAt)}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50 md:hidden" />
              </div>

              <div className="hidden min-w-0 text-xs text-muted-foreground md:block">
                <p className="inline-flex items-center gap-1">
                  <Clock3 className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                  Last seen{" "}
                  {formatDate(customer.lastSeenAt || customer.createdAt)}
                </p>
                {customer.lastLoginAt && (
                  <p className="mt-1 truncate pl-4 text-[11px] text-muted-foreground/60">
                    Logged in {formatDate(customer.lastLoginAt)}
                  </p>
                )}
              </div>

              <div className="hidden min-w-0 md:block">
                <p className="text-sm font-semibold text-foreground">
                  {customer.ordersCount || 0} orders
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {inr(customer.lifetimeSpend)} spent
                </p>
              </div>

              <div className="hidden min-w-0 items-center justify-end gap-2 text-right md:flex">
                <CreditCard className="h-3.5 w-3.5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-primary">
                    {inr(customer.walletBalance)}
                  </p>
                  <p className="text-xs text-primary">
                    {customer.points || 0} pts
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3 md:hidden">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Orders &amp; spend
                  </p>
                  <p className="mt-0.5 truncate text-xs font-semibold text-foreground">
                    {customer.ordersCount || 0} orders ·{" "}
                    {inr(customer.lifetimeSpend)}
                  </p>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Wallet &amp; points
                  </p>
                  <div className="mt-0.5 flex items-center justify-end gap-1">
                    <CreditCard className="h-3 w-3 shrink-0 text-primary" />
                    <span className="truncate text-xs font-semibold text-primary">
                      {inr(customer.walletBalance)} · {customer.points || 0} pts
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            className="h-10 gap-1.5 px-3 text-xs sm:text-sm"
            disabled={page <= 1}
            onClick={() => changePage(page - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>
          <span className="text-center text-xs font-medium text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            type="button"
            className="h-10 gap-1.5 px-3 text-xs sm:text-sm"
            disabled={page >= totalPages}
            onClick={() => changePage(page + 1)}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md p-5 shadow-none sm:p-6">
            <h2 className="text-lg font-bold">Add customer</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Walk-in customers can be added manually.
            </p>
            <form onSubmit={addCustomer} className="mt-4 space-y-4">
              <div>
                <Label>Name *</Label>
                <Input
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Customer name"
                  required
                />
              </div>
              <div>
                <Label>Phone *</Label>
                <PhoneInput
                  value={form.phone}
                  onChange={(phone) => setForm({ ...form, phone })}
                  required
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
                  placeholder="Optional"
                />
              </div>
              <div className="mt-5 flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setShowAdd(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="flex-1"
                  disabled={adding}
                >
                  {adding ? "Adding..." : "Add customer"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
