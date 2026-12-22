"use client";

/* What moved the customer's outstanding: bills put on account and payments. */

import Link from "next/link";
import { HandCoins } from "lucide-react";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { date, inr } from "./format";

const METHODS = { cash: "Cash", upi: "UPI", card: "Card", other: "Other" };

/* A short, plain description of one history row. */
function describe(entry) {
  if (entry.kind === "collected") {
    const how = METHODS[entry.method] ? ` (${METHODS[entry.method]})` : "";
    return { text: `Payment collected${how}`, note: entry.note };
  }

  if (entry.note) return { text: entry.note, note: null };

  return {
    text: Number(entry.amount) > 0 ? "Put on account with bill" : "Cleared with bill",
    note: null,
  };
}

export function OutstandingHistory({ id, detail }) {
  const entries = (detail.outstandingEntries || []).map((entry) => ({
    ...entry,
    rowId: entry.id,
  }));
  const { pageRows, pagination } = useClientPagination(entries);

  const orderLink = (entry) =>
    entry.orderId ? (
      <Link
        href={withReturnTo(
          `/business/orders?view=pos&orderId=${encodeURIComponent(entry.orderId)}`,
          `/business/customers/${encodeURIComponent(id)}?tab=outstanding`,
        )}
        className="font-semibold text-primary hover:underline"
        onClick={(event) => event.stopPropagation()}
      >
        #{String(entry.orderId).slice(0, 8)}
      </Link>
    ) : null;

  const what = (entry) => {
    const { text, note } = describe(entry);

    return (
      <div className="min-w-0">
        <p className="font-medium text-foreground">
          {text} {orderLink(entry)}
        </p>
        {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
      </div>
    );
  };

  /* Money owed goes up in red, a payment brings it down in green. */
  const amount = (entry) => {
    const value = Number(entry.amount);

    return (
      <span className={`font-semibold tabular-nums ${value > 0 ? "text-danger" : "text-success"}`}>
        {value > 0 ? "+" : "−"}
        {inr(Math.abs(value))}
      </span>
    );
  };

  const columns = [
    { key: "date", header: "Date", cell: (entry) => <span className="text-muted-foreground">{date(entry.createdAt)}</span> },
    { key: "what", header: "Description", cell: what },
    { key: "amount", header: "Amount", className: "text-right", cell: amount },
    {
      key: "balance",
      header: "Balance owed",
      className: "text-right",
      cell: (entry) => <span className="tabular-nums text-foreground">{inr(entry.balanceAfter)}</span>,
    },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      rowKey="rowId"
      itemLabel="entries"
      empty={{ icon: HandCoins, title: "No outstanding activity yet." }}
      pagination={pagination}
      renderCard={(entry) => (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {what(entry)}
            <p className="mt-0.5 text-xs text-muted-foreground">{date(entry.createdAt)}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm">{amount(entry)}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Owes {inr(entry.balanceAfter)}</p>
          </div>
        </div>
      )}
    />
  );
}
