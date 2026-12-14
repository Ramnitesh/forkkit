"use client";

export default function FocusCard({
  topSource,
  topPages,
  signupStarts,
  signupCompletionRate,
  handleTrafficViewChange,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">What to focus on</p>
      <h3 className="mt-1 text-lg font-bold text-slate-900">Traffic quality and next step</h3>
      <div className="mt-4 space-y-3 text-sm">
        <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
          <span className="font-semibold text-slate-900">Best source: </span>
          {topSource
            ? `${topSource.source} brought ${topSource.visitors} unique visitor${topSource.visitors === 1 ? "" : "s"}${topSource.campaign ? ` via ${topSource.campaign}` : ""}.`
            : "Source data will appear after visitors arrive from a referrer or UTM campaign."}
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
          <span className="font-semibold text-slate-900">Interest: </span>
          {topPages.length
            ? `${topPages[0].path} is the most opened page with ${topPages[0].views} views.`
            : "Page interest will appear after traffic is recorded."}
        </div>
        <div className="rounded-xl bg-amber-50 p-3 text-amber-800">
          <span className="font-semibold">Recommended action: </span>
          {signupStarts > 0 && signupCompletionRate < 50
            ? "Review OTP delivery and signup steps—less than half of starters have completed."
            : topSource
              ? "Use the same UTM campaign/source pattern in your next promotion so results stay comparable."
              : "Add UTM links to ads, Instagram, WhatsApp, and partner links to see exactly what drives signups."}
        </div>
        <button
          type="button"
          onClick={() => handleTrafficViewChange("visitors")}
          className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
        >
          Open visitor journeys and see where people stopped
        </button>
      </div>
    </section>
  );
}
