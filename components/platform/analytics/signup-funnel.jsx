"use client";

export default function SignupFunnel({
  signupCompletionRate,
  signupStarts,
  signupCompleted,
  signupDropOffs,
  signupFailed,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Signup funnel</p>
          <h3 className="mt-1 text-lg font-bold text-slate-900">Are visitors becoming businesses?</h3>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">{signupCompletionRate}% completed</span>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2">
        {[
          { label: "Started", value: signupStarts, tone: "bg-indigo-500" },
          { label: "Created", value: signupCompleted, tone: "bg-emerald-500" },
          { label: "Did not finish", value: signupDropOffs, tone: "bg-rose-500" },
        ].map((step) => (
          <div key={step.label} className="rounded-xl bg-slate-50 p-3">
            <span className={`block h-1.5 rounded-full ${step.tone}`} />
            <div className="mt-3 text-xl font-bold text-slate-900">{step.value.toLocaleString("en-IN")}</div>
            <div className="mt-0.5 text-xs text-slate-500">{step.label}</div>
          </div>
        ))}
      </div>

      <p className="mt-4 text-sm text-slate-600">
        {signupStarts === 0
          ? "No one has started signup in this period yet. Focus first on traffic and signup-page visits."
          : signupDropOffs === 0
            ? "Everyone who started has completed signup so far. Keep the current flow simple."
            : `${signupDropOffs} visitor${signupDropOffs === 1 ? "" : "s"} left before creating a business. Check the signup flow, OTP delivery, and recent failed-signup events.`}
        {signupFailed > 0 && ` ${signupFailed} signup request${signupFailed === 1 ? " was" : "s were"} recorded as failed.`}
      </p>
    </section>
  );
}
