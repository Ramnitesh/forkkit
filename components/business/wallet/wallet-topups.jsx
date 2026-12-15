"use client";

/* Top-up requests: pending ones to review, then the approved and rejected. */

import { useState } from "react";
import { Check, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import DataList from "@/components/common/data-list";
import FilterChips from "@/components/common/filter-chips";
import StatusBadge, { statusTone } from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { normalizePhone } from "@/lib/core/phone";
import { inr, shortDate } from "./wallet-format";

export function WalletTopups({ requests, onReview }) {
  const [status, setStatus] = useState("pending");

  const counts = {
    pending: requests.filter((r) => r.status === "pending").length,
    approved: requests.filter((r) => r.status === "approved").length,
    rejected: requests.filter((r) => r.status === "rejected").length,
  };
  const rows = requests.filter((r) => r.status === status);
  const { pageRows, pagination } = useClientPagination(rows, status);

  const columns = [
    {
      key: "customer",
      header: "Customer",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{r.customerName || "Customer"}</p>
          <p className="text-xs text-muted-foreground">{normalizePhone(r.customerPhone)}</p>
        </div>
      ),
    },
    { key: "amount", header: "Amount", cell: (r) => <span className="font-semibold tabular-nums">{inr(r.amount)}</span> },
    { key: "note", header: "Payment note", cell: (r) => <span className="text-muted-foreground">{r.note || "-"}</span> },
    { key: "date", header: "Requested", cell: (r) => <span className="text-muted-foreground">{shortDate(r.createdAt)}</span> },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <div>
          <StatusBadge tone={statusTone(r.status)} className="capitalize">
            {r.status}
          </StatusBadge>
          {r.status === "rejected" && r.adminNote && <p className="mt-1 text-xs text-muted-foreground">{r.adminNote}</p>}
        </div>
      ),
    },
    ...(status === "pending" ? [{ key: "actions", header: "Actions", className: "text-right" }] : []),
  ];

  return (
    <div className="space-y-3">
      <FilterChips
        label="Request status"
        value={status}
        onChange={setStatus}
        options={[
          ["pending", `Pending (${counts.pending})`],
          ["approved", `Approved (${counts.approved})`],
          ["rejected", `Rejected (${counts.rejected})`],
        ]}
      />

      <DataList
        columns={columns}
        rows={pageRows}
        rowKey="id"
        itemLabel="requests"
        pagination={pagination}
        rowActions={status === "pending" ? (r) => [
          { label: `Credit ${inr(r.amount)}`, icon: Check, onSelect: () => onReview(r.id, "approve") },
          { label: "Reject", icon: X, onSelect: () => onReview(r.id, "reject"), destructive: true },
        ] : undefined}
        empty={{ icon: Wallet, title: `No ${status} top-up requests` }}
      />
    </div>
  );
}
