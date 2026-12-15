"use client";

import { Activity } from "lucide-react";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { RECENT_LABELS } from "@/components/platform/analytics/constants";
import { formatLastActivity } from "@/components/platform/analytics/format";

/* What tenants are doing across their dashboards right now, newest first. */
export default function RecentActivity({ recent }) {
  const rows = recent.map((entry, index) => ({
    ...entry,
    rowId: entry.id || `${entry.tenantId}-${entry.createdAt}-${entry.eventType}-${index}`,
  }));
  const { pageRows, pagination } = useClientPagination(rows);

  const columns = [
    {
      key: "store",
      header: "Store",
      cell: (entry) => (
        <span className="font-medium text-foreground">
          {entry.tenantName || (entry.tenantSlug ? <StoreSlugLink slug={entry.tenantSlug} prefix="" /> : "Store")}
        </span>
      ),
    },
    { key: "event", header: "Activity", cell: (entry) => <span className="text-foreground">{RECENT_LABELS[entry.eventType] || entry.eventType}</span> },
    {
      key: "page",
      header: "Page",
      cell: (entry) => <span className="text-xs text-muted-foreground">{entry.pagePath && entry.pagePath !== "/business/features" ? entry.pagePath : "-"}</span>,
    },
    { key: "time", header: "When", className: "text-right", cell: (entry) => <span className="text-xs text-muted-foreground">{formatLastActivity(entry.createdAt)}</span> },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      rowKey="rowId"
      itemLabel="events"
      pagination={pagination}
      empty={{ icon: Activity, title: "No recent activity" }}
    />
  );
}
