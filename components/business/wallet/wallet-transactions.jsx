"use client";

/* The wallet ledger: every credit and debit, newest first. Read only. */

import { useMemo, useState } from "react";
import { ReceiptText } from "lucide-react";
import DataList from "@/components/common/data-list";
import FilterChips from "@/components/common/filter-chips";
import SearchInput from "@/components/common/search-input";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { normalizePhone } from "@/lib/core/phone";
import { inr, shortDate } from "./wallet-format";

const amountText = (txn) => (
  <span className={`font-semibold tabular-nums ${txn.type === "credit" ? "text-success" : "text-danger"}`}>
    {txn.type === "credit" ? "+" : "−"}
    {inr(txn.amount)}
  </span>
);

export function WalletTransactions({ transactions, loading, error }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();

    return transactions.filter((txn) => {
      if (type !== "all" && txn.type !== type) return false;
      if (!q) return true;

      return [txn.customerName, txn.customerPhone, txn.reason].some((value) => String(value || "").toLowerCase().includes(q));
    });
  }, [transactions, search, type]);

  const { pageRows, pagination } = useClientPagination(rows, `${search}|${type}`);

  const columns = [
    { key: "date", header: "Date", cell: (txn) => <span className="text-muted-foreground">{shortDate(txn.createdAt)}</span> },
    {
      key: "customer",
      header: "Customer",
      cell: (txn) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{txn.customerName || "Unnamed"}</p>
          <p className="text-xs text-muted-foreground">{normalizePhone(txn.customerPhone)}</p>
        </div>
      ),
    },
    { key: "reason", header: "Reason", cell: (txn) => <span className="text-foreground">{txn.reason || txn.type}</span> },
    {
      key: "type",
      header: "Type",
      cell: (txn) => (
        <StatusBadge tone={txn.type === "credit" ? "success" : "danger"} className="capitalize">
          {txn.type}
        </StatusBadge>
      ),
    },
    { key: "amount", header: "Amount", className: "text-right", cell: amountText },
    { key: "balance", header: "Balance after", className: "text-right", cell: (txn) => <span className="tabular-nums">{inr(txn.balanceAfter)}</span> },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Search customer or reason" label="Search transactions" className="sm:max-w-xs" />
        <FilterChips
          label="Transaction type"
          value={type}
          onChange={setType}
          options={[
            ["all", "All"],
            ["credit", "Credits"],
            ["debit", "Debits"],
          ]}
        />
      </div>

      <DataList
        columns={columns}
        rows={pageRows}
        rowKey="id"
        loading={loading}
        error={error}
        itemLabel="transactions"
        pagination={pagination}
        empty={{ icon: ReceiptText, title: search || type !== "all" ? "No matching transactions" : "No wallet transactions yet" }}
        renderCard={(txn) => (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{txn.customerName || "Unnamed"}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {txn.reason || txn.type} · {shortDate(txn.createdAt)}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm">{amountText(txn)}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Bal {inr(txn.balanceAfter)}</p>
            </div>
          </div>
        )}
      />
    </div>
  );
}
