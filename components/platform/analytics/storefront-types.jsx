"use client";

import { templateLabel } from "@/components/platform/analytics/constants";

export default function StorefrontTypes({ templates }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900 mb-1">
        Storefront types
      </h3>

      <p className="mb-4 text-xs text-slate-400">
        Which templates attract the traffic
      </p>

      <div className="flex flex-wrap gap-2">
        {templates.length === 0 ? (
          <p className="text-sm text-slate-400">No data yet.</p>
        ) : (
          templates.map((item) => (
            <span
              key={item.template}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {templateLabel(item.template)}

              <span className="font-bold">
                {item.views.toLocaleString("en-IN")}
              </span>
            </span>
          ))
        )}
      </div>
    </div>
  );
}
