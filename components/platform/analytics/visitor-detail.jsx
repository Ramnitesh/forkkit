"use client";

import { ArrowLeft, Globe } from "lucide-react";
import { formatLastActivity } from "@/components/platform/analytics/format";
import VisitorTimeline from "@/components/platform/analytics/visitor-timeline";

export default function VisitorDetail({
  closeVisitor,
  selectedVisitor,
  visitorViewsTotal,
  visitorViewsLoading,
  visitorViews,
  visitorViewsOffset,
  loadMoreVisitorViews,
}) {
  return (
    <>
      <button
        type="button"
        onClick={closeVisitor}
        className="inline-flex items-center gap-1.5 text-sm font-medium border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to visitors
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="break-all font-mono text-sm font-semibold text-slate-900">
              {selectedVisitor.visitorId}
            </h3>

            <p className="mt-1 text-xs text-slate-400">
              {visitorViewsTotal} journey events · first seen{" "}
              {formatLastActivity(selectedVisitor.firstSeenAt)}
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
            {[
              selectedVisitor.city,
              selectedVisitor.region,
              selectedVisitor.country,
            ]
              .filter(Boolean)
              .join(", ") || "Unknown location"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-slate-400">Views</div>

            <div className="text-lg font-bold text-slate-900">
              {selectedVisitor.views}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-400">Pages</div>

            <div className="text-lg font-bold text-slate-900">
              {selectedVisitor.pages}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-400">Device</div>

            <div className="text-sm font-semibold text-slate-800">
              {selectedVisitor.deviceType || "-"}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-400">
              Timezone
            </div>

            <div className="text-sm font-semibold text-slate-800">
              {selectedVisitor.timezone || "-"}
            </div>
          </div>
        </div>
      </div>

      <VisitorTimeline
        visitorViewsLoading={visitorViewsLoading}
        visitorViews={visitorViews}
        visitorViewsOffset={visitorViewsOffset}
        visitorViewsTotal={visitorViewsTotal}
        loadMoreVisitorViews={loadMoreVisitorViews}
      />
    </>
  );
}
