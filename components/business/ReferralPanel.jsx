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
import { Label } from "@/components/ui/label";
import { ProfileCircle } from "@/components/business/ProfileCircle";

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

          <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-muted-foreground sm:text-sm">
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
        <div className="space-y-4 sm:space-y-6">
          {/* =====================================================
              SETTINGS
          ===================================================== */}

          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:col-span-2">
                <div>
                  <Label htmlFor="referral-active" className="text-xs font-bold text-slate-800">
                    Program running <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700">{form.isActive ? "Active" : "Off"}</span>
                  </Label>

                  <p className="mt-0.5 max-w-xs text-[9px] leading-tight text-slate-500">
                    Off means new referrals cannot be created. Rewards already
                    earned still pay out.
                  </p>
                </div>

                <input
                  id="referral-active"
                  type="checkbox"
                  checked={form.isActive}
                  onChange={set("isActive")}
                  className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 p-0.5 transition checked:bg-orange-500 checked:after:ml-4 checked:after:block checked:after:h-4 checked:after:w-4 checked:after:rounded-full checked:after:bg-white after:block after:h-4 after:w-4 after:rounded-full after:bg-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
              <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-xs font-bold text-slate-800">Rules &amp; Wallet Credits</h3>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${dirty ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-600"}`}>{dirty ? "Unsaved" : "Saved"}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-2">

              <div>
                <Label htmlFor="referrer-reward" className="text-[10px] font-bold text-slate-700">Referrer Reward</Label>

                <div className="relative mt-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><Input id="referrer-reward" type="number" min="0" step="1" value={form.referrerRewardAmount} onChange={set("referrerRewardAmount")} className="h-8 rounded-xl border-slate-200 bg-slate-50 pl-7 text-xs" /></div>

                <p className="mt-1 text-[9px] text-slate-400 sm:text-xs"><span className="sm:hidden">Credit for sharer</span><span className="hidden sm:inline">Wallet credit for the customer who shared their code.</span></p>
              </div>

              <div>
                <Label htmlFor="referred-reward" className="text-[10px] font-bold text-slate-700">New Customer Reward</Label>

                <div className="relative mt-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><Input id="referred-reward" type="number" min="0" step="1" value={form.referredRewardAmount} onChange={set("referredRewardAmount")} className="h-8 rounded-xl border-slate-200 bg-slate-50 pl-7 text-xs" /></div>

                <p className="mt-1 text-[9px] text-slate-400 sm:text-xs"><span className="sm:hidden">Instant coupon / credit</span><span className="hidden sm:inline">Wallet credit for the customer who signed up with the code. Paid when the code is applied; cancelling the qualifying order reverses it.</span></p>
              </div>

              <div>
                <Label htmlFor="min-order" className="text-[10px] font-bold text-slate-700">Min. order value</Label>

                <div className="relative mt-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><Input id="min-order" type="number" min="0" step="1" value={form.minOrderValue} onChange={set("minOrderValue")} className="h-8 rounded-xl border-slate-200 bg-slate-50 pl-7 text-xs" /></div>

                <p className="mt-1 text-[9px] text-slate-400">
                  ₹ 0 = no minimum
                </p>
              </div>

              <div>
                <Label htmlFor="window-days" className="text-[10px] font-bold text-slate-700">Referral window</Label>

                <div className="relative mt-1"><Input id="window-days" type="number" min="0" step="1" value={form.attributionWindowDays} onChange={set("attributionWindowDays")} className="h-8 rounded-xl border-slate-200 bg-slate-50 pr-10 text-xs" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">days</span></div>

                <p className="mt-1 text-[9px] text-slate-400 sm:text-xs"><span className="sm:hidden">Limit after signup</span><span className="hidden sm:inline">How long after signup their first order can still qualify. Use 0 for no limit.</span></p>
              </div>

              <div className="col-span-2 md:col-span-2">
                <Label htmlFor="qualifies-on" className="text-[10px] font-bold text-slate-700">Qualifies on</Label>

                <select
                  id="qualifies-on"
                  value={form.qualifiesOn}
                  onChange={set("qualifiesOn")}
                  className="mt-1 h-8 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-orange-500"
                >
                  {QUALIFIES_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <p className="mt-1 text-[9px] text-slate-400 sm:text-xs"><span className="sm:hidden">Which completed records trigger payout.</span><span className="hidden sm:inline">Which kinds of completed record pay out a reward.</span></p>
              </div>

              <div className="col-span-2 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 md:col-span-2">
                <div>
                  <Label htmlFor="require-paid" className="text-[10px] font-bold text-slate-700">
                    Require payment
                  </Label>

                  <p className="text-[9px] text-slate-500">
                    Only pay out once the order or booking is actually paid.
                  </p>
                </div>

                <input
                  id="require-paid"
                  type="checkbox"
                  checked={form.requirePaid}
                  onChange={set("requirePaid")}
                  className="h-4 w-4 shrink-0 accent-orange-500"
                />
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <Button
                onClick={save}
                disabled={saving || !dirty}
                className="h-8 bg-gradient-to-r from-orange-500 to-rose-500 px-3 text-xs"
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
          </div>

          {/* =====================================================
              STATS
          ===================================================== */}

          {stats && (
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
              <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
                <p className="text-[10px] font-medium text-slate-500 sm:text-xs">Total referrals</p>
                <div className="mt-2 flex items-end justify-between gap-1"><p className="text-2xl font-bold leading-none text-slate-900">{stats.total}</p><span className="rounded bg-slate-50 px-1.5 py-0.5 text-[8px] text-slate-400">All time</span></div>
              </div>

              <div className="rounded-xl border border-amber-100 bg-white p-3 shadow-sm">
                <p className="text-[10px] font-medium text-amber-600 sm:text-xs">Awaiting first order</p>
                <div className="mt-2 flex items-end justify-between gap-1"><p className="text-2xl font-bold leading-none text-amber-600">{stats.pending}</p><Hourglass className="h-3.5 w-3.5 text-amber-400" /></div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
                <p className="text-[10px] font-medium text-slate-500 sm:text-xs">Rewarded</p>
                <div className="mt-2 flex items-end justify-between gap-1"><p className="text-2xl font-bold leading-none text-emerald-600">{stats.credited}</p><span className="text-[8px] text-slate-400">Claims</span></div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
                <p className="text-[10px] font-medium text-slate-500 sm:text-xs">Paid out to wallets</p>
                <div className="mt-2 flex items-end justify-between gap-1"><p className="text-2xl font-bold leading-none text-slate-900">{inr(stats.paidOut)}</p><span className="text-[8px] text-slate-400">Total</span></div>
              </div>
            </div>
          )}

          {/* =====================================================
              REFERRAL LIST
          ===================================================== */}

          <div>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
              <h3 className="text-sm font-bold sm:text-base">Referrals</h3>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
                <div className="relative min-w-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name, phone or code"
                    className="h-8 w-full border-slate-200 bg-slate-50 pl-8 text-[10px] sm:h-9 sm:w-64 sm:text-sm"
                  />
                </div>

                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-background px-2 text-[10px] outline-none focus:border-orange-500 sm:h-9 sm:px-3 sm:text-sm"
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
                  className="h-8 px-2 text-[10px] sm:h-9 sm:px-3 sm:text-sm"
                >
                  <RefreshCcw
                    className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
              </div>
            </div>

            {referrals.length === 0 ? (
              <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No referrals yet. Share your own code from the storefront, or
                share the program in your store to get started.
              </p>
            ) : (
              <>
              <div className="space-y-2 sm:hidden">
                {referrals.map((referral) => {
                  const Icon = STATUS_ICONS[referral.status] || Clock3;
                  const statusLabel = STATUS_LABELS[referral.status] || referral.status;

                  return (
                    <article key={referral.id} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <ProfileCircle name={referral.referredName} phone={referral.referredPhone} className="h-7 w-7 text-[10px]" />
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-bold text-slate-800">{referral.referredName || "Unnamed"}</p>
                            <p className="text-[9px] text-slate-500">{maskPhone(referral.referredPhone)}</p>
                          </div>
                        </div>
                        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 text-[8px] font-semibold ${STATUS_STYLES[referral.status] || "bg-neutral-100 text-neutral-600"}`}>
                          <Icon className="h-2.5 w-2.5" /> {statusLabel}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1 rounded-lg bg-slate-50 px-2 py-1.5 text-[9px]">
                        <div className="flex justify-between gap-2"><span className="text-slate-400">Referred by:</span><span className="truncate font-semibold text-slate-700">{referral.referrerName || "—"} <span className="font-normal text-slate-400">({maskPhone(referral.referrerPhone)})</span></span></div>
                        <div className="flex justify-between gap-2"><span className="text-slate-400">Qualifying status:</span><span className="font-medium text-slate-700">{referral.qualifyingOrderId ? "Qualified" : referral.status === "expired" ? "Expired" : "Not yet"}</span></div>
                        <div className="flex justify-between gap-2"><span className="text-slate-400">Bonus expires:</span><span className="font-medium text-slate-700">{referral.expiresAt ? formatDate(referral.expiresAt) : "—"}</span></div>
                      </div>

                      <div className="mt-2 border-t border-slate-100 pt-2 text-[9px]">
                        <span className="text-slate-500">Split: <b className="text-slate-700">Referrer {inr(referral.referrerRewardAmount)}</b> <span className="text-slate-300">·</span> <b className="text-slate-700">New {inr(referral.referredRewardAmount)}</b></span>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="hidden overflow-x-auto rounded-xl border sm:block">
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
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
