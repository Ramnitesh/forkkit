"use client";

import StoreSlugLink from "@/components/ui/store-slug-link";
import { RECENT_LABELS } from "@/components/platform/analytics/constants";
import { formatLastActivity } from "@/components/platform/analytics/format";

export default function RecentActivity({ recent }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-bold text-foreground mb-1">
        Latest activity
      </h3>

      <p className="mb-4 text-xs text-muted-foreground">
        What tenants are doing across their dashboards right now
      </p>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {recent.map((entry) => (
          <div
            key={
              entry.id ||
              `${entry.tenantId}-${entry.createdAt}-${entry.eventType}`
            }
            className="flex items-start gap-2.5 rounded-xl bg-muted px-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-foreground">
                {entry.tenantName ||
                  (entry.tenantSlug ? (
                    <StoreSlugLink
                      slug={entry.tenantSlug}
                      prefix=""
                    />
                  ) : (
                    "Store"
                  ))}
              </div>

              <div className="truncate text-xs text-muted-foreground">
                {RECENT_LABELS[entry.eventType] || entry.eventType}
                {entry.pagePath &&
                  entry.pagePath !== "/business/features" &&
                  ` · ${entry.pagePath}`}
              </div>
            </div>

            <span className="shrink-0 text-[11px] text-muted-foreground">
              {formatLastActivity(entry.createdAt)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
