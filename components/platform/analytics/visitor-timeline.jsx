"use client";

import StoreSlugLink from "@/components/ui/store-slug-link";
import { VISITOR_EVENT_LABELS } from "@/components/platform/analytics/constants";
import { formatLastActivity, maskIp, referrerHost } from "@/components/platform/analytics/format";

export default function VisitorTimeline({
  visitorViewsLoading,
  visitorViews,
  visitorViewsOffset,
  visitorViewsTotal,
  loadMoreVisitorViews,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h3 className="font-bold text-slate-900">
          Journey timeline
        </h3>

        <p className="text-xs text-slate-400">
          Every page and signup event, newest first
        </p>
      </div>

      {visitorViewsLoading && visitorViews.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-400">
          Loading views…
        </div>
      ) : visitorViews.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-400">
          No tracked journey events for this visitor.
        </div>
      ) : (
        <>
          <div className="divide-y divide-slate-100">
            {visitorViews.map((view) => (
              <div
                key={view.id}
                className="flex items-start gap-3 px-5 py-3"
              >
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-400" />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-800">
                    {VISITOR_EVENT_LABELS[view.eventType] || view.eventType}
                  </div>

                  <div className="truncate text-[11px] text-slate-400">
                    <span className="font-medium text-slate-500">
                      {view.tenantName ||
                        (view.tenantSlug ? (
                          <StoreSlugLink
                            slug={view.tenantSlug}
                            prefix=""
                          />
                        ) : (
                          "Platform site"
                        ))}
                    </span>

                    {view.pagePath && ` · ${view.pagePath}`}
                    {view.referrer
                      ? ` · via ${referrerHost(view.referrer)}`
                      : " · direct"}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-[11px] font-medium text-slate-600">
                    {formatLastActivity(view.createdAt)}
                  </div>

                  <div className="text-[10px] text-slate-400">
                    {[view.city, view.region, view.country]
                      .filter(Boolean)
                      .join(", ") || "Unknown"}
                    {view.clientIp
                      ? ` · ${maskIp(view.clientIp)}`
                      : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {visitorViewsOffset + 50 < visitorViewsTotal && (
            <div className="border-t border-slate-200 p-3 text-center">
              <button
                type="button"
                onClick={loadMoreVisitorViews}
                disabled={visitorViewsLoading}
                className="rounded-xl border px-4 py-2 text-xs font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
              >
                {visitorViewsLoading
                  ? "Loading…"
                  : "Load more views"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
