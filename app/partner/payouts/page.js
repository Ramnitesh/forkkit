"use client";

import { useCallback, useEffect, useState } from "react";
import { Receipt } from "lucide-react";

import DataList from "@/components/common/data-list";
import PageHeader from "@/components/common/page-header";
import StatCard from "@/components/common/stat-card";
import StatusBadge, { statusTone } from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { partnerApi } from "@/components/partner/partnerApi";

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

const columns = [
  { key: "period", header: "Period", cell: (payout) => <span className="font-medium text-foreground">{payout.periodMonth}</span> },
  { key: "amount", header: "Amount", cell: (payout) => <span className="font-semibold text-foreground">{inr(payout.amount)}</span> },
  {
    key: "status",
    header: "Status",
    cell: (payout) => (
      <StatusBadge tone={payout.status === "approved" ? "info" : statusTone(payout.status)} className="capitalize">
        {payout.status}
      </StatusBadge>
    ),
  },
  { key: "method", header: "Method", cell: (payout) => <span className="uppercase">{payout.method || "-"}</span> },
  { key: "reference", header: "Reference", cell: (payout) => payout.reference || "-" },
  {
    key: "paidAt",
    header: "Paid on",
    cell: (payout) => (payout.paidAt ? new Date(payout.paidAt).toLocaleDateString("en-IN") : "-"),
  },
];

export default function PartnerPayoutsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await partnerApi("payouts"));
    } catch (err) {
      setError(err?.message || "Unable to load payouts.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const payouts = data?.payouts || [];
  const totals = data?.totals;
  const { pageRows, pagination } = useClientPagination(payouts);

  return (
    <div>
      <PageHeader title="Payouts" description="Monthly settlements of your available commissions." />

      {totals && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatCard large label="Available" value={inr(totals.available)} />
          <StatCard large label="In payouts" value={inr(Number(totals.pending || 0) + Number(totals.approved || 0))} />
          <StatCard large label="Paid to date" value={inr(totals.paid)} />
        </div>
      )}

      <DataList
        columns={columns}
        rows={pageRows}
        loading={!data && !error}
        error={error}
        pagination={pagination}
        itemLabel="payouts"
        empty={{ icon: Receipt, title: "No payouts yet", description: "Your available commissions are settled monthly." }}
      />
    </div>
  );
}
