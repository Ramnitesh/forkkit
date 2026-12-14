"use client";

import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/status-badge";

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
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={closeVisitor}>
        <ArrowLeft className="h-4 w-4" />
        Back to visitors
      </Button>

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="break-all font-mono text-sm font-semibold text-foreground">
              {selectedVisitor.visitorId}
            </h3>

            <p className="mt-1 text-xs text-muted-foreground">
              {visitorViewsTotal} journey events · first seen{" "}
              {formatLastActivity(selectedVisitor.firstSeenAt)}
            </p>
          </div>

          <StatusBadge tone="primary">
            <Globe className="h-3.5 w-3.5" />
            {[
              selectedVisitor.city,
              selectedVisitor.region,
              selectedVisitor.country,
            ]
              .filter(Boolean)
              .join(", ") || "Unknown location"}
          </StatusBadge>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-muted-foreground">Views</div>

            <div className="text-lg font-bold text-foreground">
              {selectedVisitor.views}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-muted-foreground">Pages</div>

            <div className="text-lg font-bold text-foreground">
              {selectedVisitor.pages}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-muted-foreground">Device</div>

            <div className="text-sm font-semibold text-foreground">
              {selectedVisitor.deviceType || "-"}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-muted-foreground">
              Timezone
            </div>

            <div className="text-sm font-semibold text-foreground">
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
