"use client";

import { Button } from "@/components/ui/button";
import DataList from "@/components/common/data-list";
import SearchInput from "@/components/common/search-input";
import StatusBadge from "@/components/common/status-badge";

import { Globe, Users } from "lucide-react";
import { visitorJourneyStatus } from "@/components/platform/analytics/constants";
import { formatLastActivity, shortVisitorId } from "@/components/platform/analytics/format";

export default function VisitorList({
  visitorQuery,
  setVisitorQuery,
  handleVisitorSearch,
  visitorTotal,
  dateFrom,
  dateTo,
  visitorLoading,
  visitors,
  openVisitor,
  visitorOffset,
  loadMoreVisitors,
}) {
  const columns = [
    {
      key: "visitor",
      header: "Visitor journey",
      cell: (visitor) => (
        <>
          <div className="break-all font-mono text-xs text-foreground">{shortVisitorId(visitor.visitorId)}</div>
          <div className="text-[11px] text-muted-foreground">first seen {formatLastActivity(visitor.firstSeenAt)}</div>
        </>
      ),
    },
    {
      key: "status",
      header: "Current status",
      cell: (visitor) => {
        const status = visitorJourneyStatus(visitor);
        return (
          <>
            <StatusBadge tone={status.tone}>{status.title}</StatusBadge>
            <div className="mt-1 max-w-56 text-[11px] leading-4 text-muted-foreground">{status.detail}</div>
          </>
        );
      },
    },
    {
      key: "source",
      header: "Came from",
      className: "text-xs text-muted-foreground",
      cell: (visitor) => visitor.source || "Direct / unknown",
    },
    {
      key: "location",
      header: "Location",
      className: "text-xs text-muted-foreground",
      cell: (visitor) => (
        <>
          <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
          {[visitor.city, visitor.region, visitor.country].filter(Boolean).join(", ") || "Unknown"}
        </>
      ),
    },
    {
      key: "device",
      header: "Device",
      className: "text-xs text-muted-foreground",
      cell: (visitor) => visitor.deviceType || "-",
    },
    {
      key: "seen",
      header: "Last activity",
      className: "text-right text-xs text-muted-foreground",
      cell: (visitor) => formatLastActivity(visitor.lastSeenAt),
    },
  ];

  return (
    <>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          handleVisitorSearch();
        }}
      >
        <SearchInput
          value={visitorQuery}
          onChange={setVisitorQuery}
          placeholder="Search visitor id or page path…"
          label="Search visitors"
          className="max-w-sm"
        />
        <Button type="submit">Search</Button>
        <span className="ml-auto text-xs text-muted-foreground">
          {visitorTotal} unique {visitorTotal === 1 ? "visitor" : "visitors"} · {dateFrom} to {dateTo}
        </span>
      </form>

      <DataList
        columns={columns}
        rows={visitors}
        rowKey="visitorId"
        loading={visitorLoading}
        onRowClick={openVisitor}
        empty={{ icon: Users, title: "No visitors yet", description: "No visitors or signup journeys were recorded in this window yet." }}
      />

      {visitors.length > 0 && visitorOffset + 50 < visitorTotal && (
        <div className="text-center">
          <Button type="button" variant="outline" size="sm" onClick={loadMoreVisitors} disabled={visitorLoading}>
            {visitorLoading ? "Loading…" : "Load more visitors"}
          </Button>
        </div>
      )}
    </>
  );
}
