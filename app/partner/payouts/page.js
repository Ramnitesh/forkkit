"use client";

import { useCallback, useEffect, useState } from "react";

import { partnerApi } from "@/components/partner/partnerApi";

const STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  approved: "bg-sky-50 text-sky-700 ring-sky-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
};

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function PartnerPayoutsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await partnerApi("payouts"));
    } catch (err) {
      setError(err?.message || "Unable to load payouts.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const payouts = data?.payouts || [];
  const totals = data?.totals;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Payouts</h1>

        <p className="text-sm text-slate-500">
          Monthly settlements of your available commissions.
        </p>
      </div>

      {totals ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Available</div>
            <div className="mt-1 text-xl font-black text-sky-600">{inr(totals.available)}</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">In payouts</div>
            <div className="mt-1 text-xl font-black text-slate-900">
              {inr(Number(totals.pending || 0) + Number(totals.approved || 0))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Paid to date</div>
            <div className="mt-1 text-xl font-black text-emerald-600">{inr(totals.paid)}</div>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : !data ? (
        <div className="text-sm text-slate-500">Loading…</div>
      ) : payouts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No payouts yet. Your available commissions are settled monthly.
        </div>
      ) : (
        <>
          {/* MOBILE CARDS */}
          <div className="space-y-3 sm:hidden">
            {payouts.map((payout) => (
              <div
                key={payout.id}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-700">{payout.periodMonth}</div>
                    <div className="mt-1 text-lg font-black text-slate-900">
                      {inr(payout.amount)}
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                      STATUS_STYLES[payout.status] || "bg-slate-50 text-slate-600 ring-slate-200"
                    }`}
                  >
                    {payout.status}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-slate-400">Method</div>
                    <div className="uppercase text-slate-700">{payout.method || "—"}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Paid on</div>
                    <div className="text-slate-700">
                      {payout.paidAt
                        ? new Date(payout.paidAt).toLocaleDateString("en-IN")
                        : "—"}
                    </div>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <div className="text-slate-400">Reference</div>
                    <div className="truncate text-slate-700">{payout.reference || "—"}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Paid on</th>
                </tr>
              </thead>

              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-medium text-slate-700">{payout.periodMonth}</td>

                    <td className="px-4 py-3 font-semibold text-slate-900">{inr(payout.amount)}</td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                          STATUS_STYLES[payout.status] || "bg-slate-50 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {payout.status}
                      </span>
                    </td>

                    <td className="px-4 py-3 uppercase text-slate-500">{payout.method || "—"}</td>

                    <td className="px-4 py-3 text-slate-500">{payout.reference || "—"}</td>

                    <td className="px-4 py-3 text-slate-500">
                      {payout.paidAt ? new Date(payout.paidAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
