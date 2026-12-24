"use client";

/* Every payment received on a membership (or on a shared group's term), with what it covered and where the account stood after it. */

import { IndianRupee } from "lucide-react";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { formatMembershipDate, inr } from "../utils";

const KIND = { enrol: "Paid on joining", due: "Due collected", topup: "Credit added", earlier: "Paid earlier" };
const METHOD = { wallet: "Customer wallet", manual: "Cash / UPI", cash: "Cash", upi: "UPI", card: "Card" };
const time = (value) => (value ? new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");

export default function PaymentHistory({ usage }) {
  const price = Number(usage.membership?.planPrice || 0);

  /* Oldest first to add up what was paid so far, then shown newest first. */
  const ordered = (usage.usages || [])
    .filter((entry) => entry.entryType === "payment")
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  let running = 0;
  const rows = ordered
    .map((entry, index) => {
      running = Math.round((running + Number(entry.amount || 0)) * 100) / 100;
      return {
        ...entry,
        rowId: `${entry.id ?? index}`,
        paidSoFar: running,
        dueAfter: price > 0 ? Math.max(0, Math.round((price - running) * 100) / 100) : null,
      };
    })
    .reverse();

  const { pageRows, pagination } = useClientPagination(rows, "", 10);
  const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const members = new Set(rows.map((row) => row.customerName).filter(Boolean)).size > 1;

  const kind = (p) => <span className="font-medium text-success">{KIND[p.kind] || "Payment"}</span>;
  const method = (p) => <span className="text-muted-foreground">{METHOD[p.paymentType] || (p.kind === "earlier" ? "Not recorded" : "-")}</span>;
  const money = (v) => <span className="tabular-nums text-foreground">{inr(v)}</span>;
  const due = (p) =>
    p.dueAfter === null ? (
      <span className="text-muted-foreground">-</span>
    ) : p.dueAfter > 0 ? (
      <span className="font-semibold tabular-nums text-danger">{inr(p.dueAfter)}</span>
    ) : (
      <StatusBadge tone="success">Fully paid</StatusBadge>
    );

  const columns = [
    {
      key: "date",
      header: "Date",
      cell: (p) => (
        <span className="text-muted-foreground">
          {formatMembershipDate(p.createdAt)}
          <span className="block text-[11px]">{time(p.createdAt)}</span>
        </span>
      ),
    },
    ...(members ? [{ key: "who", header: "Paid by", cell: (p) => <span className="font-medium text-foreground">{p.customerName || "-"}</span> }] : []),
    { key: "kind", header: "Payment for", cell: kind },
    { key: "method", header: "Method", cell: method },
    {
      key: "amount",
      header: "Received",
      className: "text-right",
      cell: (p) => <span className="font-semibold tabular-nums text-success">+{inr(p.amount)}</span>,
    },
    { key: "so-far", header: "Total paid", className: "text-right", cell: (p) => money(p.paidSoFar) },
    { key: "due", header: "Due after", className: "text-right", cell: due },
  ];

  return (
    <div className="space-y-2">
      {rows.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {rows.length} payment{rows.length === 1 ? "" : "s"} · <span className="font-semibold text-foreground">{inr(total)}</span> received in total
        </p>
      )}
      <DataList
        columns={columns}
        rows={pageRows}
        rowKey="rowId"
        itemLabel="payments"
        empty={{ icon: IndianRupee, title: "No payments recorded yet." }}
        pagination={pagination}
        renderCard={(p) => (
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm">{kind(p)}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formatMembershipDate(p.createdAt)} {time(p.createdAt)}
                  {members && p.customerName ? ` · ${p.customerName}` : ""}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums text-success">+{inr(p.amount)}</p>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>{METHOD[p.paymentType] || (p.kind === "earlier" ? "Not recorded" : "-")}</span>
              <span>Paid {inr(p.paidSoFar)}</span>
              <span>{p.dueAfter === null ? "" : p.dueAfter > 0 ? `Due ${inr(p.dueAfter)}` : "Fully paid"}</span>
            </div>
          </div>
        )}
      />
    </div>
  );
}
