"use client";

import DataList from "@/components/common/data-list";

const COLUMNS = [
  { key: "source", header: "Source", className: "font-medium text-foreground", cell: (item) => item.source },
  { key: "visitors", header: "Visitors", className: "text-right", cell: (item) => item.visitors },
  { key: "started", header: "Started", className: "text-right", cell: (item) => item.signupStarts },
  {
    key: "created",
    header: "Created",
    className: "text-right font-semibold text-success",
    cell: (item) => item.signupCompleted,
  },
  {
    key: "rate",
    header: "Rate",
    className: "text-right",
    cell: (item) => `${item.signupStarts ? Math.round((item.signupCompleted / item.signupStarts) * 100) : 0}%`,
  },
];

export default function SourceConversion({ sourceConversion }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-bold text-foreground">Which source creates businesses?</h3>
      <p className="mt-1 text-xs text-muted-foreground">Compare visitors with people who actually completed signup.</p>
      {sourceConversion.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Source conversion data appears after tracked signup journeys are collected.</p>
      ) : (
        <div className="mt-4">
          <DataList bare columns={COLUMNS} rows={sourceConversion} rowKey="source" />
        </div>
      )}
    </section>
  );
}
