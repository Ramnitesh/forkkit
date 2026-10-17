"use client";

import { useCallback, useEffect, useState } from "react";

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

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900">Earnings</h1>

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
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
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
                <tr key={commission.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(commission.createdAt).toLocaleDateString("en-IN")}
                  </td>

                  <td className="px-4 py-3 text-slate-700">
                    {commission.tenantName || "—"}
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
