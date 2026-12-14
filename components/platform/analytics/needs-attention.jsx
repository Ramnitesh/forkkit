"use client";

export default function NeedsAttention({
  handleTrafficViewChange,
  signupDropOffs,
  dropOffOwners,
  attention,
  signupFailed,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Needs attention</p>
          <h3 className="mt-1 text-lg font-bold text-slate-900">Problems that need a decision</h3>
          <p className="mt-1 text-sm text-slate-500">Only signup drop-offs and actual dashboard errors are shown here.</p>
        </div>
        <button type="button" onClick={() => handleTrafficViewChange("visitors")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          Open journeys
        </button>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {signupDropOffs > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="font-semibold text-amber-900">{signupDropOffs} signup drop-off{signupDropOffs === 1 ? "" : "s"}</div>
            <p className="mt-1 text-xs leading-5 text-amber-800">People started signup but did not create a business. Open visitor journeys to see whether they stopped at OTP or verification.</p>
            {dropOffOwners.length > 0 && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-white/80 p-2 text-[11px] text-slate-700">
                <div className="font-bold text-amber-800">{attention.signupDropOffsCount || dropOffOwners.length} owner details</div>
                {dropOffOwners.slice(0, 5).map((owner) => (
                  <div key={owner.visitorId} className="mt-1 flex justify-between gap-2">
                    <span className="min-w-0 truncate">{owner.ownerName || "Unnamed"} · {owner.ownerPhone || "No phone"}</span>
                    <span className="shrink-0 font-semibold text-amber-700">{owner.step}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {signupFailed > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <div className="font-semibold text-rose-900">{signupFailed} failed signup request{signupFailed === 1 ? "" : "s"}</div>
            <p className="mt-1 text-xs leading-5 text-rose-800">Review the journey timeline for the affected visitor to identify the failed stage.</p>
          </div>
        )}
        {(attention.tenantErrors || []).slice(0, 3).map((item) => (
          <div key={item.tenantId} className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <div className="font-semibold text-rose-900">{item.name}: {item.errors} dashboard error{item.errors === 1 ? "" : "s"}</div>
            <p className="mt-1 text-xs leading-5 text-rose-800">Last reported on {item.lastPagePath || "an unknown dashboard page"}. Open Tenant activity to investigate.</p>
          </div>
        ))}
        {!signupDropOffs && !signupFailed && !(attention.tenantErrors || []).length && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">No signup failures or dashboard errors were recorded in this period.</div>
        )}
      </div>
    </section>
  );
}
