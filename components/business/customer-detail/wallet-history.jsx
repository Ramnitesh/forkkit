"use client";

/* Wallet activity: a table on desktop, compact rows on phones, paged. */

import { Wallet } from "lucide-react";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { date, inr } from "./format";

export function WalletHistory({ detail }) {
  const transactions = (detail.walletTransactions || []).map((txn, index) => ({
    ...txn,
    rowId: `${txn.createdAt || "txn"}-${index}`,
  }));
  const { pageRows, pagination } = useClientPagination(transactions);

  const amount = (txn) => (
    <span className={`font-semibold tabular-nums ${txn.type === "credit" ? "text-success" : "text-danger"}`}>
      {txn.type === "credit" ? "+" : "−"}
      {inr(txn.amount)}
    </span>
  );

  const columns = [
    { key: "date", header: "Date", cell: (txn) => <span className="text-muted-foreground">{date(txn.createdAt)}</span> },
    { key: "reason", header: "Description", cell: (txn) => <span className="font-medium text-foreground">{txn.reason || txn.type}</span> },
    {
      key: "type",
      header: "Type",
      cell: (txn) => (
        <StatusBadge tone={txn.type === "credit" ? "success" : "danger"} className="capitalize">
          {txn.type}
        </StatusBadge>
      ),
    },
    { key: "amount", header: "Amount", className: "text-right", cell: amount },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      rowKey="rowId"
      itemLabel="transactions"
      empty={{ icon: Wallet, title: "No wallet activity yet." }}
      pagination={pagination}
      renderCard={(txn) => (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{txn.reason || txn.type}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{date(txn.createdAt)}</p>
          </div>
          <span className="shrink-0 text-sm">{amount(txn)}</span>
        </div>
      )}
    />
  );
}
