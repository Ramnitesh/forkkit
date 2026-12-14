"use client";

export default function FeatureInterest({ attention }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900">What tenants want next</h3>
      <p className="mt-1 text-xs text-slate-500">Features tenants opened or added from the Features page.</p>
      {(attention.featureInterest || []).length === 0 ? <p className="mt-4 text-sm text-slate-400">Feature interest appears after tenants explore the Features page.</p> : <div className="mt-4 space-y-2">{attention.featureInterest.map((item, index) => <div key={item.featureKey} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5"><span className="w-5 text-xs font-bold text-slate-400">{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{item.featureKey}</span><span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-700">{item.count} interest action{item.count === 1 ? "" : "s"}</span></div>)}</div>}
    </section>
  );
}
