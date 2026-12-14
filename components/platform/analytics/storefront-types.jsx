"use client";

import { templateLabel } from "@/components/platform/analytics/constants";

export default function StorefrontTypes({ templates }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-bold text-foreground mb-1">
        Storefront types
      </h3>

      <p className="mb-4 text-xs text-muted-foreground">
        Which templates attract the traffic
      </p>

      <div className="flex flex-wrap gap-2">
        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data yet.</p>
        ) : (
          templates.map((item) => (
            <span
              key={item.template}
              className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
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
