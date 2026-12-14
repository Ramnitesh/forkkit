"use client";

import DataList from "@/components/common/data-list";


const COLUMNS = [
  {
    key: "query",
    header: "Search term",
    className: "max-w-[18rem] truncate text-foreground",
    cell: (item) => item.query,
  },
  { key: "searches", header: "Searches", className: "text-right", cell: (item) => item.searches },
  { key: "visitors", header: "Visitors", className: "text-right", cell: (item) => item.visitors },
];

export default function VisitorSearches({ traffic }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-bold text-foreground">
        What visitors search
      </h3>
      <p className="mb-4 mt-1 text-xs text-muted-foreground">
        Catalog searches from storefront home and all-products
        pages.
      </p>
      {(traffic?.searches || []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No catalog searches in this period yet.
        </p>
      ) : (
        <DataList bare columns={COLUMNS} rows={traffic.searches} rowKey="query" />
      )}
    </section>
  );
}
