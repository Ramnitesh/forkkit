"use client";

import { Fragment, useCallback, useEffect, useState } from "react";

import { partnerApi } from "@/components/partner/partnerApi";

const STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  qualified: "bg-sky-50 text-sky-700 ring-sky-200",
  payable: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  reversed: "bg-red-50 text-red-700 ring-red-200",
  rejected: "bg-slate-100 text-slate-600 ring-slate-200",
};

const STATUS_OPTIONS = ["all", "pending", "qualified", "payable", "paid", "reversed"];

const STATUS_INFO = {
  pending: {
    title: "Pending (Hold Period)",
    description:
      "Commission created on approved payment. It waits out the qualification hold (to allow refunds/reversals) before becoming eligible for payout.",
    action: "No action needed. It will auto-qualify after the hold period ends.",
  },
  qualified: {
    title: "Qualified (Eligible)",
    description:
      "Passed hold period and eligible for payout. Will be included in the next payout batch when the admin creates one.",
    action: "No action needed. Admin will include in upcoming payout batch.",
  },
  payable: {
    title: "Payable (In Batch)",
    description: "Included in a payout batch and awaiting admin approval/payment.",
    action: "Wait for admin to approve and mark as paid.",
  },
  paid: {
    title: "Paid",
    description: "Payout completed and transferred to your account.",
    action: "Completed.",
  },
  reversed: {
    title: "Reversed/Clawback",
    description: "Payment was refunded/reversed. If paid, a clawback was applied to future payouts.",
    action: "No action needed.",
  },
  rejected: {
    title: "Rejected",
    description: "Commission rejected by admin.",
    action: "Contact admin for details if needed.",
  },
};

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function commissionEligibleDate(commission, holdDays) {
  return new Date(
    new Date(commission.createdAt).getTime() + holdDays * 24 * 60 * 60 * 1000,
  ).toLocaleDateString("en-IN");
}

/** Shared expanded detail block used by both the table and mobile cards. */
function CommissionDetail({ commission, holdDays }) {
  const info = STATUS_INFO[commission.status];

  return (
    <div className="space-y-2 text-sm">
      <div className="font-medium text-slate-900">
        {info?.title || commission.status}
      </div>

      <p className="text-slate-600">{info?.description}</p>

      <p className="text-slate-500">
        <span className="font-medium">Next step:</span> {info?.action}
      </p>

      {commission.status === "pending" ? (
        <p className="text-slate-500">
          <span className="font-medium">Tip:</span> Commissions qualify after{" "}
          <span className="font-semibold">
            {holdDays} day{holdDays === 1 ? "" : "s"}
          </span>{" "}
          hold period set by admin. Created on{" "}
          {new Date(commission.createdAt).toLocaleDateString("en-IN")}, it will
          become eligible around{" "}
          <span className="font-semibold">
            {commissionEligibleDate(commission, holdDays)}
          </span>
          . Once qualified, it appears as Available and goes into the next payout
          batch.
        </p>
      ) : null}

      <div className="grid gap-1 text-xs text-slate-500 sm:grid-cols-2">
        <div>Rate: {(Number(commission.rate || 0) * 100).toFixed(0)}%</div>
        <div>Gross: {inr(commission.grossAmount)}</div>
        <div>Created: {new Date(commission.createdAt).toLocaleString("en-IN")}</div>
        {commission.qualifiedAt ? (
          <div>Qualified: {new Date(commission.qualifiedAt).toLocaleString("en-IN")}</div>
        ) : null}
        {commission.paidAt ? (
          <div>Paid: {new Date(commission.paidAt).toLocaleString("en-IN")}</div>
        ) : null}
        {commission.payoutId ? <div>Payout ID: {commission.payoutId}</div> : null}
      </div>
    </div>
  );
}

function SummaryCard({ label, value, tone = "slate" }) {
  const tones = {
    slate: "text-slate-900",
    amber: "text-amber-600",
    emerald: "text-emerald-600",
    sky: "text-sky-600",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>

      <div className={`mt-1 text-xl font-black ${tones[tone] || tones.slate}`}>{value}</div>
    </div>
  );
}

export default function PartnerEarningsPage() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("all");
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(null);

  const load = useCallback(async () => {
    try {
      const result = await partnerApi("earnings", {
        query: { status: status === "all" ? undefined : status },
      });

      setData(result);
    } catch (err) {
      setError(err?.message || "Unable to load earnings.");
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = data?.totals;
  const commissions = data?.commissions || [];
  const holdDays = Number(data?.settings?.qualificationHoldDays || 7);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Earnings</h1>

        <p className="text-sm text-slate-500">
          Every commission you have earned, and where it stands.
        </p>
      </div>

      {totals ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <SummaryCard label="Pending" value={inr(totals.pending)} tone="amber" />
          <SummaryCard label="Available" value={inr(totals.available)} tone="sky" />
          <SummaryCard label="Paid" value={inr(totals.paid)} tone="emerald" />
          <SummaryCard label="Total earned" value={inr(totals.earned)} />
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <span className="text-sm text-slate-500">Filter:</span>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option === "all" ? "All statuses" : option}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : !data ? (
        <div className="text-sm text-slate-500">Loading…</div>
      ) : commissions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No commissions yet.
        </div>
      ) : (
        <>
          {/* MOBILE CARDS */}
          <div className="space-y-3 sm:hidden">
            {commissions.map((commission) => {
              const open = expanded === commission.id;

              return (
                <div
                  key={commission.id}
                  className="rounded-xl border border-slate-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : commission.id)}
                    className="flex w-full items-start justify-between gap-3 p-4 text-left"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900">
                        {commission.tenantName || "-"}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {new Date(commission.createdAt).toLocaleDateString("en-IN")} ·{" "}
                        {commission.typeLabel}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className={`font-semibold ${
                          commission.amount < 0 ? "text-red-600" : "text-slate-900"
                        }`}
                      >
                        {inr(commission.amount)}
                      </div>

                      <span
                        className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                          STATUS_STYLES[commission.status] ||
                          "bg-slate-50 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {commission.status}
                      </span>
                    </div>
                  </button>

                  {open ? (
                    <div className="border-t border-slate-100 bg-slate-50/50 p-4">
                      <CommissionDetail commission={commission} holdDays={holdDays} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Merchant</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>

              <tbody>
                {commissions.map((commission) => (
                  <Fragment key={commission.id}>
                    <tr
                      className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                      onClick={() =>
                        setExpanded((prev) => (prev === commission.id ? null : commission.id))
                      }
                    >
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(commission.createdAt).toLocaleDateString("en-IN")}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {commission.tenantName || "-"}
                      </td>

                      <td className="px-4 py-3 text-slate-600">{commission.typeLabel}</td>

                      <td className="px-4 py-3 text-xs capitalize text-slate-500">
                        {String(commission.sourceType || "").replace("_", " ")}
                      </td>

                      <td
                        className={`px-4 py-3 text-right font-semibold ${
                          commission.amount < 0 ? "text-red-600" : "text-slate-900"
                        }`}
                      >
                        {inr(commission.amount)}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                            STATUS_STYLES[commission.status] || "bg-slate-50 text-slate-600 ring-slate-200"
                          }`}
                        >
                          {commission.status}
                        </span>
                      </td>
                    </tr>

                    {expanded === commission.id ? (
                      <tr className="bg-slate-50/50">
                        <td colSpan={6} className="px-4 py-3">
                          <CommissionDetail commission={commission} holdDays={holdDays} />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
