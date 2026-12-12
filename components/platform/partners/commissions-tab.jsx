"use client";

/* The commission ledger. */

import { COMMISSION_STATUS_STYLES, Pill, inr } from "./pills";

export function CommissionsTab({
  commissionStatus,
  setCommissionStatus,
  commissions,
  reverseCommission,
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <select
          value={commissionStatus}
          onChange={(e) => setCommissionStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="qualified">Qualified</option>
          <option value="payable">Payable</option>
          <option value="paid">Paid</option>
          <option value="reversed">Reversed</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Beneficiary</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Merchant</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody>
            {commissions.map((commission) => (
              <tr
                key={commission.id}
                className="border-b border-slate-100 last:border-0"
              >
                <td className="px-4 py-3 text-slate-500">
                  {new Date(commission.createdAt).toLocaleDateString(
                    "en-IN",
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">
                    {commission.accountName || "-"}
                  </div>
                  <div className="text-xs capitalize text-slate-400">
                    {commission.accountType}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {commission.typeLabel}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {commission.tenantName || "-"}
                </td>
                <td className="px-4 py-3 text-xs capitalize text-slate-500">
                  {String(commission.sourceType || "").replace("_", " ")}
                </td>
                <td
                  className={`px-4 py-3 text-right font-semibold ${ commission.amount < 0 ? "text-red-600" : "text-slate-900" }`}
                >
                  {inr(commission.amount)}
                  {commission.reversalOfId ? (
                    <span className="ml-1 text-xs text-red-500">
                      clawback
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <Pill
                    status={commission.status}
                    styles={COMMISSION_STATUS_STYLES}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  {!["reversed", "rejected"].includes(
                    commission.status,
                  ) && !commission.reversalOfId ? (
                    <button
                      onClick={() => reverseCommission(commission)}
                      className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200"
                    >
                      Reverse
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}

            {commissions.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  No commissions.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
