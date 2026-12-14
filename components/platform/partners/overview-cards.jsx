"use client";

/* The totals shown above the tabs. */

import { inr } from "./pills";

export function PartnerOverviewCards({
  overview,
}) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="text-xs uppercase tracking-wide text-slate-500">
          Partners
        </div>
        <div className="mt-1 text-xl font-black text-slate-900">
          {overview.accounts?.partners || 0}
        </div>
        <div className="text-xs text-slate-400">
          {overview.accounts?.agents || 0} agents ·{" "}
          {overview.accounts?.managers || 0} managers
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="text-xs uppercase tracking-wide text-slate-500">
          Pending approval
        </div>
        <div className="mt-1 text-xl font-black text-amber-600">
          {overview.accounts?.pendingApproval || 0}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="text-xs uppercase tracking-wide text-slate-500">
          Commission owed
        </div>
        <div className="mt-1 text-xl font-black text-sky-600">
          {inr(
            Number(overview.commissions?.pending || 0) +
              Number(overview.commissions?.available || 0),
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="text-xs uppercase tracking-wide text-slate-500">
          Paid to date
        </div>
        <div className="mt-1 text-xl font-black text-emerald-600">
          {inr(overview.commissions?.paid)}
        </div>
      </div>
    </div>
  );
}
