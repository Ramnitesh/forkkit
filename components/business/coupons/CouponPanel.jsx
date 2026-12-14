"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Gift,
  Loader2,
  RefreshCcw,
  Search,
  Check,
  Clock3,
  Hourglass,
  XCircle,
  Ban,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";
import StatCard from "@/components/common/stat-card";
import SearchInput from "@/components/common/search-input";
import SelectField from "@/components/common/select-field";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const STATUS_TONES = {
  pending: "warning",
  qualified: "info",
  credited: "success",
  expired: "neutral",
  rejected: "danger",
};

const STATUS_LABELS = {
  pending: "Awaiting first order",
  qualified: "Qualified",
  credited: "Rewarded",
  expired: "Expired",
  rejected: "Rejected",
};

const STATUS_ICONS = {
  pending: Clock3,
  qualified: Check,
  credited: Gift,
  expired: XCircle,
  rejected: Ban,
};

const QUALIFIES_OPTIONS = [
  { value: "both", label: "Orders and bookings" },
  { value: "order", label: "Orders only" },
  { value: "booking", label: "Bookings only" },
];

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "credited", label: "Rewarded" },
  { value: "expired", label: "Expired" },
];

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

function maskPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 4) return phone || "-";
  return `•••••• ${digits.slice(-4)}`;
}

/**
 * Referral Rewards management.
 *
 * Lives here rather than in its own /business page because the Features page
 * embeds it: once the `coupons` feature is active, its Manage panel renders
 * this so activation and configuration live in one place, exactly like
 * WalletPanel and MembershipPanel.
 *
 * Rewards are paid as wallet credits on both sides once the redeemer
 * customer's qualifying order or booking is completed. Amounts are snapshotted
 * onto each coupon when it is created, so editing the amounts below only
 * affects coupons made from now on - it never rewrites what someone has
 * already earned.
 *
 * `embedded` drops the page-level heading, since the feature card above
 * already names the feature.
 */
export default function CouponPanel({ embedded = false }) {
  const [program, setProgram] = useState(null);
  const [data, setData] = useState(null);
  const [programReady, setProgramReady] = useState(false);
  const [listReady, setListReady] = useState(false);
  const loading = !(programReady && listReady);
  const [fetching, setFetching] = useState(false);
  const latest = useLatestRequest();
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const term = useDebouncedValue(search);

  /* Draft form - held separately from `program` so a half-typed edit never
     makes the on-screen settings lie about what is saved. */
  const [form, setForm] = useState({
    isActive: true,
    sharerRewardAmount: "100",
    redeemerRewardAmount: "50",
    minOrderValue: "0",
    attributionWindowDays: "30",
    qualifiesOn: "both",
    requirePaid: true,
  });

  const loadProgram = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/coupons/program", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setProgram(payload.program);
      setForm({
        isActive: Boolean(payload.program.isActive),
        sharerRewardAmount: String(payload.program.sharerRewardAmount ?? 0),
        redeemerRewardAmount: String(payload.program.redeemerRewardAmount ?? 0),
        minOrderValue: String(payload.program.minOrderValue ?? 0),
        attributionWindowDays: String(payload.program.attributionWindowDays ?? 30),
        qualifiesOn: payload.program.qualifiesOn || "both",
        requirePaid: Boolean(payload.program.requirePaid),
      });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setProgramReady(true);
    }
  }, []);

  const loadList = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");
    const isCurrent = latest();
    setFetching(true);

    try {
      const res = await fetch(
        `/api/business/coupons?status=${encodeURIComponent(status)}&q=${encodeURIComponent(term)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Failed to load");

      if (isCurrent()) setData(payload);
    } catch (error) {
      if (isCurrent()) toast.error(error.message);
    } finally {
      if (isCurrent()) {
        setListReady(true);
        setFetching(false);
      }
    }
  }, [status, term, latest]);

  useEffect(() => {
    loadProgram();
  }, [loadProgram]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const set = (key) => (event) => {
    const value = event?.target?.type === "checkbox"
      ? event.target.checked
      : event?.target?.value;

    setForm((current) => ({ ...current, [key]: value }));
  };

  async function save() {
    setSaving(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/coupons/program", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          isActive: form.isActive,
          sharerRewardAmount: Number(form.sharerRewardAmount),
          redeemerRewardAmount: Number(form.redeemerRewardAmount),
          minOrderValue: Number(form.minOrderValue),
          attributionWindowDays: Number(form.attributionWindowDays),
          qualifiesOn: form.qualifiesOn,
          requirePaid: form.requirePaid,
        }),
      });

      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Failed to save");

      setProgram(payload.program);

      toast.success("Coupon settings saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await Promise.all([loadProgram(), loadList()]);
    setRefreshing(false);
  }

  const stats = data?.stats;
  const coupons = data?.coupons || [];
  const couponPages = useClientPagination(coupons, `${status}|${term}`);

  const dirty =
    program &&
    (form.isActive !== Boolean(program.isActive) ||
      Number(form.sharerRewardAmount) !== program.sharerRewardAmount ||
      Number(form.redeemerRewardAmount) !== program.redeemerRewardAmount ||
      Number(form.minOrderValue) !== program.minOrderValue ||
      Number(form.attributionWindowDays) !== program.attributionWindowDays ||
      form.qualifiesOn !== program.qualifiesOn ||
      form.requirePaid !== Boolean(program.requirePaid));

  const couponColumns = [
    {
      key: "redeemer",
      header: "Redeemer customer",
      cell: (coupon) => (
        <>
          <p className="font-medium">{coupon.redeemerName || "Unnamed"}</p>
          <p className="text-xs text-muted-foreground">{maskPhone(coupon.redeemerPhone)}</p>
        </>
      ),
    },
    {
      key: "sharer",
      header: "Sharer",
      cell: (coupon) => (
        <>
          <p className="font-medium">{coupon.sharerName || "-"}</p>
          <p className="text-xs text-muted-foreground">{maskPhone(coupon.sharerPhone)}</p>
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (coupon) => {
        const Icon = STATUS_ICONS[coupon.status] || Clock3;
        return (
          <StatusBadge tone={STATUS_TONES[coupon.status]}>
            <Icon className="h-3 w-3" />
            {STATUS_LABELS[coupon.status] || coupon.status}
          </StatusBadge>
        );
      },
    },
    {
      key: "qualifying",
      header: "Qualifying",
      className: "text-xs",
      cell: (coupon) =>
        coupon.qualifyingOrderId ? (
          <>
            <p className="font-medium capitalize">
              {coupon.qualifyingOrderType} · {inr(coupon.qualifyingOrderTotal)}
            </p>
            <p className="text-muted-foreground">{formatDate(coupon.qualifiedAt)}</p>
          </>
        ) : (
          <span className="text-muted-foreground">
            {coupon.status === "expired" ? `Expired ${formatDate(coupon.expiresAt)}` : "Not yet"}
          </span>
        ),
    },
    {
      key: "rewards",
      header: "Rewards",
      className: "text-right",
      cell: (coupon) => (
        <>
          <p className="text-xs text-muted-foreground">
            Sharer {inr(coupon.sharerRewardAmount)}
            {" · "}
            New {inr(coupon.redeemerRewardAmount)}
          </p>

          {/*
           * The two sides settle at different moments, so they get separate
           * lines rather than one "Paid" derived from `status`. The redeemer
           * customer's bonus is credited the moment the code binds - `status`
           * is still "pending" then, so anything reading the coupon state off
           * `status` alone reports money that has already moved as unpaid.
           */}
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {coupon.redeemerClawbackedAt
              ? "Bonus reversed"
              : coupon.redeemerCreditedAt
                ? `Bonus paid ${formatDate(coupon.redeemerCreditedAt)}`
                : "Bonus not credited"}
          </p>

          <p className={`text-[11px] font-semibold ${coupon.sharerCreditedAt ? "text-success" : ""}`}>
            {coupon.sharerCreditedAt
              ? `Sharer paid ${formatDate(coupon.sharerCreditedAt)}`
              : coupon.status === "expired"
                ? "Window closed"
                : "Awaiting first order"}
          </p>
        </>
      ),
    },
  ];

  return (
    <div className={embedded ? "" : "space-y-5"}>
      {!embedded && (
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <Gift className="h-5 w-5 text-primary" />
            Referral Rewards
          </h2>

          <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-muted-foreground sm:text-sm">
            Customers get their own share code. When a new customer signs up with
            it and completes a qualifying order, both sides are credited into
            their wallets.
          </p>
        </div>
      )}

      {loading ? (
        <ListSkeleton />
      ) : (
        <div className="space-y-4 sm:space-y-6">
          {/* =====================================================
              SETTINGS
          ===================================================== */}

          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3 shadow-sm md:col-span-2">
                <div>
                  <Label htmlFor="coupon-active">
                    Program running <span className="ml-1 rounded bg-success-surface px-1.5 py-0.5 text-[8px] font-bold text-success">{form.isActive ? "Active" : "Off"}</span>
                  </Label>

                  <p className="mt-0.5 max-w-xs text-xs text-muted-foreground">
                    Off means new coupons cannot be created. Rewards already
                    earned still pay out.
                  </p>
                </div>

                <Switch
                  id="coupon-active"
                  checked={form.isActive}
                  onCheckedChange={(isActive) => setForm((current) => ({ ...current, isActive }))}
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-3 shadow-sm sm:p-4">
              <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                <h3>Rules &amp; Wallet Credits</h3>
                <StatusBadge tone={dirty ? "warning" : "success"}>{dirty ? "Unsaved" : "Saved"}</StatusBadge>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-2">

              <div>
                <Label htmlFor="sharer-reward">Sharer Reward</Label>

                <div className="relative mt-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">₹</span><Input id="sharer-reward" type="number" min="0" step="1" value={form.sharerRewardAmount} onChange={set("sharerRewardAmount")} className="pl-7 text-xs" /></div>

                <p className="mt-1 text-xs text-muted-foreground"><span className="sm:hidden">Credit for sharer</span><span className="hidden sm:inline">Wallet credit for the customer who shared their code.</span></p>
              </div>

              <div>
                <Label htmlFor="redeemer-reward">New Customer Reward</Label>

                <div className="relative mt-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">₹</span><Input id="redeemer-reward" type="number" min="0" step="1" value={form.redeemerRewardAmount} onChange={set("redeemerRewardAmount")} className="pl-7 text-xs" /></div>

                <p className="mt-1 text-xs text-muted-foreground"><span className="sm:hidden">Instant coupon / credit</span><span className="hidden sm:inline">Wallet credit for the customer who signed up with the code. Paid when the code is applied; cancelling the qualifying order reverses it.</span></p>
              </div>

              <div>
                <Label htmlFor="min-order">Min. order value</Label>

                <div className="relative mt-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">₹</span><Input id="min-order" type="number" min="0" step="1" value={form.minOrderValue} onChange={set("minOrderValue")} className="pl-7 text-xs" /></div>

                <p className="mt-1 text-xs text-muted-foreground">
                  ₹ 0 = no minimum
                </p>
              </div>

              <div>
                <Label htmlFor="window-days">Coupon window</Label>

                <div className="relative mt-1"><Input id="window-days" type="number" min="0" step="1" value={form.attributionWindowDays} onChange={set("attributionWindowDays")} className="pr-10 text-xs" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">days</span></div>

                <p className="mt-1 text-xs text-muted-foreground"><span className="sm:hidden">Limit after signup</span><span className="hidden sm:inline">How long after signup their first order can still qualify. Use 0 for no limit.</span></p>
              </div>

              <div className="col-span-2 md:col-span-2">
                <SelectField
                  form
                  label="Qualifies on"
                  value={form.qualifiesOn}
                  onChange={(qualifiesOn) => setForm((current) => ({ ...current, qualifiesOn }))}
                  options={QUALIFIES_OPTIONS.map((option) => [option.value, option.label])}
                />

                <p className="mt-1 text-xs text-muted-foreground"><span className="sm:hidden">Which completed records trigger payout.</span><span className="hidden sm:inline">Which kinds of completed record pay out a reward.</span></p>
              </div>

              <div className="col-span-2 flex items-center justify-between rounded-xl border border-border bg-muted p-3 md:col-span-2">
                <div>
                  <Label htmlFor="require-paid">
                    Require payment
                  </Label>

                  <p className="text-xs text-muted-foreground">
                    Only pay out once the order or booking is actually paid.
                  </p>
                </div>

                <Switch
                  id="require-paid"
                  checked={form.requirePaid}
                  onCheckedChange={(requirePaid) => setForm((current) => ({ ...current, requirePaid }))}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <Button
                onClick={save}
                disabled={saving || !dirty}
                
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {dirty ? "Save settings" : "Saved"}
              </Button>

              {dirty && (
                <p className="text-xs text-muted-foreground">
                  Applies to new coupons only - existing coupons keep the
                  amounts they were created with.
                </p>
              )}
            </div>
          </div>
          </div>

          {/* =====================================================
              STATS
          ===================================================== */}

          {stats && (
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
              <StatCard large label="Total coupons" value={stats.total} hint="All time" />
              <StatCard large icon={Hourglass} label="Awaiting first order" value={stats.pending} />
              <StatCard large label="Rewarded" value={stats.credited} hint="Claims" />
              <StatCard large label="Paid out to wallets" value={inr(stats.paidOut)} hint="Total" />
            </div>
          )}

          {/* =====================================================
              COUPON LIST
          ===================================================== */}

          <div>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
              <h3 className="text-sm font-bold sm:text-base">Coupons</h3>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
                <SearchInput
                  busy={fetching || search !== term}
                  value={search}
                  onChange={setSearch}
                  placeholder="Search name, phone or code"
                  label="Search coupons"
                  className="sm:w-64"
                />

                <SelectField
                  ariaLabel="Filter by status"
                  value={status}
                  onChange={setStatus}
                  options={STATUS_FILTERS.map((option) => [option.value, option.label])}
                />

                <Button
                  size="sm"
                  variant="outline"
                  onClick={refresh}
                  disabled={refreshing}
                  className="h-11"
                >
                  <RefreshCcw
                    className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
              </div>
            </div>

            <DataList
              columns={couponColumns}
              rows={couponPages.pageRows}
              pagination={couponPages.pagination}
              itemLabel="coupons"
              empty={{
                icon: Gift,
                title: search || status ? "No matching coupons" : "No coupons yet",
                description: "Share your own code from the storefront, or share the program in your store to get started.",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
