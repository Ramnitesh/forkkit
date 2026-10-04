"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Gift,
  Loader2,
  RefreshCcw,
  Search,
  Check,
  Clock3,
  XCircle,
  Ban,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800",
  qualified: "bg-blue-100 text-blue-800",
  credited: "bg-green-100 text-green-800",
  expired: "bg-neutral-100 text-neutral-500",
  rejected: "bg-red-100 text-red-800",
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
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function maskPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 4) return phone || "—";
  return `•••••• ${digits.slice(-4)}`;
}

/**
 * Referral Rewards management.
 *
 * Lives here rather than in its own /business page because the Features page
 * embeds it: once the `referrals` feature is active, its Manage panel renders
 * this so activation and configuration live in one place, exactly like
 * WalletPanel and MembershipPanel.
 *
 * Rewards are paid as wallet credits on both sides once the referred
 * customer's qualifying order or booking is completed. Amounts are snapshotted
 * onto each referral when it is created, so editing the amounts below only
 * affects referrals made from now on — it never rewrites what someone has
 * already earned.
 *
 * `embedded` drops the page-level heading, since the feature card above
 * already names the feature.
 */
export default function ReferralPanel({ embedded = false }) {
  const [program, setProgram] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  /* Draft form — held separately from `program` so a half-typed edit never
     makes the on-screen settings lie about what is saved. */
  const [form, setForm] = useState({
    isActive: true,
    referrerRewardAmount: "100",
    referredRewardAmount: "50",
    minOrderValue: "0",
    attributionWindowDays: "30",
    qualifiesOn: "both",
    requirePaid: true,
  });

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const [programRes, listRes] = await Promise.all([
        fetch("/api/business/referrals/program", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(
          `/api/business/referrals?status=${encodeURIComponent(status)}&q=${encodeURIComponent(search)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        ),
      ]);

      const programPayload = await programRes.json();
      if (!programRes.ok) {
        throw new Error(programPayload.error || "Failed to load");
      }

      const listPayload = await listRes.json();
      if (!listRes.ok) {
        throw new Error(listPayload.error || "Failed to load");
      }

      setProgram(programPayload.program);
      setData(listPayload);

      setForm({
        isActive: Boolean(programPayload.program.isActive),
        referrerRewardAmount: String(programPayload.program.referrerRewardAmount ?? 0),
        referredRewardAmount: String(programPayload.program.referredRewardAmount ?? 0),
        minOrderValue: String(programPayload.program.minOrderValue ?? 0),
        attributionWindowDays: String(programPayload.program.attributionWindowDays ?? 30),
        qualifiesOn: programPayload.program.qualifiesOn || "both",
        requirePaid: Boolean(programPayload.program.requirePaid),
      });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    load();
  }, [load]);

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

      const res = await fetch("/api/business/referrals/program", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          isActive: form.isActive,
          referrerRewardAmount: Number(form.referrerRewardAmount),
          referredRewardAmount: Number(form.referredRewardAmount),
          minOrderValue: Number(form.minOrderValue),
          attributionWindowDays: Number(form.attributionWindowDays),
          qualifiesOn: form.qualifiesOn,
          requirePaid: form.requirePaid,
        }),
      });

      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Failed to save");

      setProgram(payload.program);

      toast.success("Referral settings saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const stats = data?.stats;
  const referrals = data?.referrals || [];

  const dirty =
    program &&
    (form.isActive !== Boolean(program.isActive) ||
      Number(form.referrerRewardAmount) !== program.referrerRewardAmount ||
      Number(form.referredRewardAmount) !== program.referredRewardAmount ||
      Number(form.minOrderValue) !== program.minOrderValue ||
      Number(form.attributionWindowDays) !== program.attributionWindowDays ||
      form.qualifiesOn !== program.qualifiesOn ||
      form.requirePaid !== Boolean(program.requirePaid));

  return (
    <div className={embedded ? "" : "space-y-5"}>
      {!embedded && (
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <Gift className="h-5 w-5 text-orange-500" />
            Referral Rewards
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Customers get their own share code. When a new customer signs up with
            it and completes a qualifying order, both sides are credited into
            their wallets.
          </p>
        </div>
      )}

      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* =====================================================
              SETTINGS
          ===================================================== */}

          <div className="rounded-xl border p-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3 md:col-span-2">
                <div>
                  <Label htmlFor="referral-active" className="font-semibold">
                    Program running
                  </Label>

                  <p className="text-xs text-muted-foreground">
                    Off means new referrals cannot be created. Rewards already
                    earned still pay out.
                  </p>
                </div>

                <input
                  id="referral-active"
                  type="checkbox"
                  checked={form.isActive}
                  onChange={set("isActive")}
                  className="h-5 w-5 shrink-0 accent-orange-500"
                />
              </div>

              <div>
                <Label htmlFor="referrer-reward">Reward for the referrer</Label>

                <Input
                  id="referrer-reward"
                  type="number"
                  min="0"
                  step="1"
                  value={form.referrerRewardAmount}
                  onChange={set("referrerRewardAmount")}
                  className="mt-1"
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Wallet credit for the customer who shared their code.
                </p>
              </div>

              <div>
                <Label htmlFor="referred-reward">Reward for the new customer</Label>

                <Input
                  id="referred-reward"
                  type="number"
                  min="0"
                  step="1"
                  value={form.referredRewardAmount}
                  onChange={set("referredRewardAmount")}
                  className="mt-1"
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Wallet credit for the customer who signed up with the code.
                  Paid the moment the code is applied, so it can be spent on the
                  order that earns the referrer their reward. Cancelling that
                  order reverses it.
                </p>
              </div>

              <div>
                <Label htmlFor="min-order">Minimum order / booking value</Label>

                <Input
                  id="min-order"
                  type="number"
                  min="0"
                  step="1"
                  value={form.minOrderValue}
                  onChange={set("minOrderValue")}
                  className="mt-1"
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Their qualifying order must reach this total. Use 0 for no
                  minimum.
                </p>
              </div>

              <div>
                <Label htmlFor="window-days">Referral window (days)</Label>

                <Input
                  id="window-days"
                  type="number"
                  min="0"
                  step="1"
                  value={form.attributionWindowDays}
                  onChange={set("attributionWindowDays")}
                  className="mt-1"
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  How long after signup their first order can still qualify. Use
                  0 for no limit.
                </p>
              </div>

              <div>
                <Label htmlFor="qualifies-on">Qualifies on</Label>

                <select
                  id="qualifies-on"
                  value={form.qualifiesOn}
                  onChange={set("qualifiesOn")}
                  className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-orange-500"
                >
                  {QUALIFIES_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <p className="mt-1 text-xs text-muted-foreground">
                  Which kinds of completed record pay out a reward.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
                <div>
                  <Label htmlFor="require-paid" className="font-semibold">
                    Require payment
                  </Label>

                  <p className="text-xs text-muted-foreground">
                    Only pay out once the order or booking is actually paid.
                  </p>
                </div>

                <input
                  id="require-paid"
                  type="checkbox"
                  checked={form.requirePaid}
                  onChange={set("requirePaid")}
                  className="h-5 w-5 shrink-0 accent-orange-500"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <Button
                onClick={save}
                disabled={saving || !dirty}
                className="bg-gradient-to-r from-orange-500 to-rose-500"
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {dirty ? "Save settings" : "Saved"}
              </Button>

              {dirty && (
                <p className="text-xs text-muted-foreground">
                  Applies to new referrals only — existing referrals keep the
                  amounts they were created with.
                </p>
              )}
            </div>
          </div>

          {/* =====================================================
              STATS
          ===================================================== */}

          {stats && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">
                  Total referrals
                </p>

                <p className="text-2xl font-extrabold">{stats.total}</p>
              </div>

              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">
                  Awaiting first order
                </p>

                <p className="text-2xl font-extrabold text-amber-600">
                  {stats.pending}
                </p>
              </div>

              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">Rewarded</p>

                <p className="text-2xl font-extrabold text-green-600">
                  {stats.credited}
                </p>
              </div>

              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">
                  Paid out to wallets
                </p>

                <p className="text-2xl font-extrabold">{inr(stats.paidOut)}</p>
              </div>
            </div>
          )}

          {/* =====================================================
              REFERRAL LIST
          ===================================================== */}

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold">Referrals</h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name, phone or code"
                    className="w-64 pl-9"
                  />
                </div>

                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  className="rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-orange-500"
                >
                  {STATUS_FILTERS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={refresh}
                  disabled={refreshing}
                >
                  <RefreshCcw
                    className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  Refresh
                </Button>
              </div>
            </div>

            {referrals.length === 0 ? (
              <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No referrals yet. Share your own code from the storefront, or
                share the program in your store to get started.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Referred customer</th>
                      <th className="px-3 py-2 font-medium">Referrer</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Qualifying</th>
                      <th className="px-3 py-2 text-right font-medium">Rewards</th>
                    </tr>
                  </thead>

                  <tbody>
                    {referrals.map((referral) => {
                      const Icon = STATUS_ICONS[referral.status] || Clock3;

                      return (
                        <tr key={referral.id} className="border-b last:border-0">
                          <td className="px-3 py-2.5">
                            <p className="font-medium">
                              {referral.referredName || "Unnamed"}
                            </p>

                            <p className="text-xs text-muted-foreground">
                              {maskPhone(referral.referredPhone)}
                            </p>
                          </td>

                          <td className="px-3 py-2.5">
                            <p className="font-medium">
                              {referral.referrerName || "—"}
                            </p>

                            <p className="text-xs text-muted-foreground">
                              {maskPhone(referral.referrerPhone)}
                            </p>
                          </td>

                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                STATUS_STYLES[referral.status] ||
                                "bg-neutral-100 text-neutral-600"
                              }`}
                            >
                              <Icon className="h-3 w-3" />
                              {STATUS_LABELS[referral.status] || referral.status}
                            </span>
                          </td>

                          <td className="px-3 py-2.5 text-xs">
                            {referral.qualifyingOrderId ? (
                              <>
                                <p className="font-medium capitalize">
                                  {referral.qualifyingOrderType} ·{" "}
                                  {inr(referral.qualifyingOrderTotal)}
                                </p>

                                <p className="text-muted-foreground">
                                  {formatDate(referral.qualifiedAt)}
                                </p>
                              </>
                            ) : (
                              <span className="text-muted-foreground">
                                {referral.status === "expired"
                                  ? `Expired ${formatDate(referral.expiresAt)}`
                                  : "Not yet"}
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 text-right">
                            <p className="text-xs text-muted-foreground">
                              Referrer {inr(referral.referrerRewardAmount)}
                              {" · "}
                              New {inr(referral.referredRewardAmount)}
                            </p>

                            {/*
                             * The two sides settle at different moments, so
                             * they get separate lines rather than one "Paid"
                             * derived from `status`. The referred customer's
                             * bonus is credited the moment the code binds —
                             * `status` is still "pending" then, so anything
                             * reading the referral state off `status` alone
                             * reports money that has already moved as unpaid.
                             */}
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {referral.referredClawbackedAt
                                ? "Bonus reversed"
                                : referral.referredCreditedAt
                                  ? `Bonus paid ${formatDate(referral.referredCreditedAt)}`
                                  : "Bonus not credited"}
                            </p>

                            <p
                              className={`text-[11px] font-semibold ${
                                referral.referrerCreditedAt
                                  ? "text-green-600"
                                  : ""
                              }`}
                            >
                              {referral.referrerCreditedAt
                                ? `Referrer paid ${formatDate(referral.referrerCreditedAt)}`
                                : referral.status === "expired"
                                  ? "Window closed"
                                  : "Awaiting first order"}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
