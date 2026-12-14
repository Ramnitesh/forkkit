"use client";

/* Payout batches and their approval. */

import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill, inr } from "./pills";
import { Check, X, IndianRupee } from "lucide-react";

function columnsFor(payoutAction) {
  return [
    { key: "period", header: "Period", cell: (payout) => <span className="font-medium text-foreground">{payout.periodMonth}</span> },
    {
      key: "partner",
      header: "Partner",
      cell: (payout) => (
        <>
          <div className="font-medium text-foreground">{payout.accountName || "-"}</div>
          <div className="text-xs text-muted-foreground">{payout.accountPhone}</div>
        </>
      ),
    },
    { key: "amount", header: "Amount", className: "text-right", cell: (payout) => <span className="font-semibold text-foreground">{inr(payout.amount)}</span> },
    { key: "method", header: "Method", cell: (payout) => <span className="uppercase">{payout.method || "-"}</span> },
    { key: "status", header: "Status", cell: (payout) => <Pill status={payout.status} money /> },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (payout) => (
        <div className="flex flex-wrap justify-end gap-2">
          {payout.status === "pending" && (
            <>
              <Button type="button" size="sm" onClick={() => payoutAction(payout, "approve")}>Approve</Button>
              <Button type="button" size="sm" variant="outline" className="text-danger" onClick={() => payoutAction(payout, "reject")}>Reject</Button>
            </>
          )}
          {payout.status === "approved" && (
            <Button type="button" size="sm" onClick={() => payoutAction(payout, "paid")}>Mark paid</Button>
          )}
          {payout.status === "paid" && <span className="text-xs text-muted-foreground">{payout.reference || "settled"}</span>}
        </div>
      ),
    },
  ];
}

function actionsFor(payout, payoutAction) {
  if (payout.status === "pending") {
    return [
      { label: "Approve", icon: Check, onSelect: () => payoutAction(payout, "approve") },
      { label: "Reject", icon: X, onSelect: () => payoutAction(payout, "reject"), destructive: true },
    ];
  }
  if (payout.status === "approved") {
    return [{ label: "Mark paid", icon: IndianRupee, onSelect: () => payoutAction(payout, "paid") }];
  }
  return [];
}

export function PayoutsTab({ periodMonth, setPeriodMonth, generateBatch, payouts, payoutAction }) {
  const { pageRows, pagination } = useClientPagination(payouts);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={periodMonth}
          onChange={(e) => setPeriodMonth(e.target.value)}
          placeholder="YYYY-MM (blank = this month)"
          aria-label="Payout month"
          className="h-11 w-64"
        />
        <Button type="button" className="h-11" onClick={generateBatch}>Generate payout batch</Button>
      </div>

      <DataList
        columns={columnsFor(payoutAction)}
        rows={pageRows}
        rowActions={(payout) => actionsFor(payout, payoutAction)}
        pagination={pagination}
        itemLabel="payouts"
        empty={{ title: "No payouts yet" }}
      />
    </div>
  );
}
