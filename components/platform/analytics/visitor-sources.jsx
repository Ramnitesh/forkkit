"use client";

import DataList from "@/components/common/data-list";

const COLUMNS = [
  { key: "source", header: "Source", className: "text-foreground", cell: (item) => item.source },
  {
    key: "campaign",
    header: "Campaign",
    className: "text-xs text-muted-foreground",
    cell: (item) => item.campaign || item.medium || "-",
  },
  { key: "visitors", header: "Visitors", className: "text-right", cell: (item) => item.visitors },
  { key: "views", header: "Views", className: "text-right", cell: (item) => item.views },
];

export default function VisitorSources({ traffic }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-bold text-foreground">Visitor sources</h3>
      <p className="mb-4 mt-1 text-xs text-muted-foreground">
        First-touch campaign or referring site. New attribution data
        starts collecting after this update.
      </p>
      {(traffic?.sources || []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No source data in this period yet.
        </p>
      ) : (
        <DataList
          bare
          columns={COLUMNS}
          rows={traffic.sources.map((item) => ({
            ...item,
            id: `${item.source}-${item.medium || ""}-${item.campaign || ""}`,
          }))}
        />
      )}
    </section>
  );
}
