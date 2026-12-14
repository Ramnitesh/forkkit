"use client";

/* Payout batches and their approval. */

import { PAYOUT_STATUS_STYLES, Pill, inr } from "./pills";

export function PayoutsTab({
  periodMonth,
  setPeriodMonth,
  generateBatch,
  payouts,
  payoutAction,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={periodMonth}
          onChange={(e) => setPeriodMonth(e.target.value)}
          placeholder="YYYY-MM (blank = this month)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <button
          onClick={generateBatch}
          className="rounded-lg px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
        >
          Generate payout batch
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3">Partner</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody>
            {payouts.map((payout) => (
              <tr
                key={payout.id}
                className="border-b border-slate-100 last:border-0"
              >
                <td className="px-4 py-3 font-medium text-slate-700">
                  {payout.periodMonth}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">
                    {payout.accountName || "-"}
                  </div>
                  <div className="text-xs text-slate-400">
                    {payout.accountPhone}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">
                  {inr(payout.amount)}
                </td>
                <td className="px-4 py-3 uppercase text-slate-500">
                  {payout.method || "-"}
                </td>
                <td className="px-4 py-3">
                  <Pill
                    status={payout.status}
                    styles={PAYOUT_STATUS_STYLES}
                  />
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2 text-xs">
                    {payout.status === "pending" ? (
                      <>
                        <button
                          onClick={() => payoutAction(payout, "approve")}
                          className="rounded-md bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 ring-1 ring-sky-200"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => payoutAction(payout, "reject")}
                          className="rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200"
                        >
                          Reject
                        </button>
                      </>
                    ) : null}

                    {payout.status === "approved" ? (
                      <button
                        onClick={() => payoutAction(payout, "paid")}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Mark paid
                      </button>
                    ) : null}

                    {payout.status === "paid" ? (
                      <span className="text-slate-400">
                        {payout.reference || "settled"}
                      </span>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}

            {payouts.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  No payouts yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
