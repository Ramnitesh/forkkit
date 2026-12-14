"use client";

/* The commission ledger. */

import DataList from "@/components/common/data-list";
import SelectField from "@/components/common/select-field";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Pill, inr } from "./pills";
import { Undo2 } from "lucide-react";

const STATUS_OPTIONS = [
  ["all", "All statuses"],
  ["pending", "Pending"],
  ["qualified", "Qualified"],
  ["payable", "Payable"],
  ["paid", "Paid"],
  ["reversed", "Reversed"],
];

const canReverse = (row) => !["reversed", "rejected"].includes(row.status) && !row.reversalOfId;

function columnsFor(reverseCommission) {
  return [
    { key: "date", header: "Date", cell: (row) => new Date(row.createdAt).toLocaleDateString("en-IN") },
    {
      key: "beneficiary",
      header: "Beneficiary",
      cell: (row) => (
        <>
          <div className="font-medium text-foreground">{row.accountName || "-"}</div>
          <div className="text-xs capitalize text-muted-foreground">{row.accountType}</div>
        </>
      ),
    },
    { key: "type", header: "Type", cell: (row) => row.typeLabel },
    { key: "merchant", header: "Merchant", cell: (row) => row.tenantName || "-" },
    { key: "source", header: "Source", cell: (row) => <span className="text-xs capitalize">{String(row.sourceType || "").replace("_", " ")}</span> },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      cell: (row) => (
        <span className={`font-semibold ${row.amount < 0 ? "text-danger" : "text-foreground"}`}>
          {inr(row.amount)}
          {row.reversalOfId && <span className="ml-1 text-xs text-danger">clawback</span>}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (row) => <Pill status={row.status} money /> },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (row) =>
        canReverse(row) ? (
          <Button type="button" size="sm" variant="outline" className="text-danger" onClick={() => reverseCommission(row)}>
            Reverse
          </Button>
        ) : null,
    },
  ];
}

export function CommissionsTab({ commissionStatus, setCommissionStatus, commissions, reverseCommission }) {
  const { pageRows, pagination } = useClientPagination(commissions, commissionStatus);

  return (
    <div className="space-y-4">
      <SelectField ariaLabel="Commission status" value={commissionStatus} onChange={setCommissionStatus} options={STATUS_OPTIONS} className="w-48" />

      <DataList
        columns={columnsFor(reverseCommission)}
        rows={pageRows}
        rowActions={(row) => [
          canReverse(row) && { label: "Reverse", icon: Undo2, onSelect: () => reverseCommission(row), destructive: true },
        ]}
        pagination={pagination}
        itemLabel="commissions"
        empty={{ title: "No commissions" }}
      />
    </div>
  );
}
