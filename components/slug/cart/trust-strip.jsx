"use client";

export function TrustStrip({ returnSettings }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div
        className={`grid gap-2 text-center ${returnSettings.enabled ? "grid-cols-3" : "grid-cols-2"}`}
      >
        <div className="flex flex-col items-center">
          <span className="mb-1 text-base">🛡️</span>
          <span className="text-[11px] font-semibold text-slate-700">
            Genuine
          </span>
          <span className="text-[10px] text-slate-400">
            Direct from us
          </span>
        </div>

        {returnSettings.enabled && (
          <div className="flex flex-col items-center">
            <span className="mb-1 text-base">🔄</span>
            <span className="text-[11px] font-semibold text-slate-700">
              Easy returns
            </span>
            <span className="text-[10px] text-slate-400">
              Within {returnSettings.windowDays} days
            </span>
          </div>
        )}

        <div className="flex flex-col items-center">
          <span className="mb-1 text-base">🔒</span>
          <span className="text-[11px] font-semibold text-slate-700">
            Secure
          </span>
          <span className="text-[10px] text-slate-400">
            Private checkout
          </span>
        </div>
      </div>

      {returnSettings.enabled && returnSettings.policy && (
        <p className="mt-3 whitespace-pre-line border-t border-slate-200 pt-3 text-center text-[11px] leading-relaxed text-slate-500">
          {returnSettings.policy}
        </p>
      )}
    </div>
  );
}
