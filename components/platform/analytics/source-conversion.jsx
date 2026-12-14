"use client";

export default function SourceConversion({ sourceConversion }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900">Which source creates businesses?</h3>
      <p className="mt-1 text-xs text-slate-500">Compare visitors with people who actually completed signup.</p>
      {sourceConversion.length === 0 ? <p className="mt-4 text-sm text-slate-400">Source conversion data appears after tracked signup journeys are collected.</p> : (
        <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs text-slate-400"><tr><th className="pb-2 font-medium">Source</th><th className="pb-2 text-right font-medium">Visitors</th><th className="pb-2 text-right font-medium">Started</th><th className="pb-2 text-right font-medium">Created</th><th className="pb-2 text-right font-medium">Rate</th></tr></thead><tbody className="divide-y divide-slate-100">{sourceConversion.map((item) => { const rate = item.signupStarts ? Math.round((item.signupCompleted / item.signupStarts) * 100) : 0; return <tr key={item.source}><td className="py-2.5 font-medium text-slate-700">{item.source}</td><td className="py-2.5 text-right">{item.visitors}</td><td className="py-2.5 text-right">{item.signupStarts}</td><td className="py-2.5 text-right font-semibold text-emerald-700">{item.signupCompleted}</td><td className="py-2.5 text-right">{rate}%</td></tr>; })}</tbody></table></div>
      )}
    </section>
  );
}
