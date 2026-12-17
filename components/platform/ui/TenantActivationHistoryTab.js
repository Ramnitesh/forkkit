"use client";

import DataList from "@/components/common/data-list";
import StatusBadge, { statusTone } from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";

function fmtDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("en-IN");
}

export default function TenantActivationHistoryTab({ activations = [] }) {
  const { pageRows, pagination } = useClientPagination(activations, String(activations.length));

  const columns = [
    {
      key: "feature",
      header: "Feature",
      cell: (a) => (
        <>
          <div className="font-medium text-foreground">{a.featureLabel || a.featureKey}</div>
          <div className="mt-1 text-xs text-muted-foreground">{a.featureKey}</div>
        </>
      ),
    },
    {
      key: "expires",
      header: "Expires",
      cell: (a) => <span className="text-muted-foreground">{a.expiresAt ? fmtDate(a.expiresAt) : "-"}</span>,
    },
    {
      key: "status",
      header: "Status",
      className: "text-right",
      cell: (a) => (
        <StatusBadge tone={statusTone(a.status)} className="capitalize">{a.status}</StatusBadge>
      ),
    },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      pagination={pagination}
      itemLabel="activations"
      empty={{ title: "No feature activation history", description: "No features have been activated for this store." }}
    />
  );
}
