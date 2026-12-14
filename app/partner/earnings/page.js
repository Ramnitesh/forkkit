"use client";

import { useCallback, useEffect, useState } from "react";
import { Wallet } from "lucide-react";

import DataList from "@/components/common/data-list";
import PageHeader from "@/components/common/page-header";
import SelectField from "@/components/common/select-field";
import StatCard from "@/components/common/stat-card";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { partnerApi } from "@/components/partner/partnerApi";
import Modal from "@/components/ui/modal";

const STATUS_TONES = {
  pending: "warning",
  qualified: "info",
  payable: "primary",
  paid: "success",
  reversed: "danger",
  rejected: "neutral",
};

const STATUS_OPTIONS = [
  ["all", "All statuses"],
  ["pending", "Pending"],
  ["qualified", "Qualified"],
  ["payable", "Payable"],
  ["paid", "Paid"],
  ["reversed", "Reversed"],
];

const STATUS_INFO = {
  pending: {
    title: "Pending (Hold Period)",
    description:
      "Commission created on approved payment. It waits out the qualification hold (to allow refunds/reversals) before becoming eligible for payout.",
    action: "No action needed. It will auto-qualify after the hold period ends.",
  },
  qualified: {
    title: "Qualified (Eligible)",
    description:
      "Passed hold period and eligible for payout. Will be included in the next payout batch when the admin creates one.",
    action: "No action needed. Admin will include in upcoming payout batch.",
  },
  payable: {
    title: "Payable (In Batch)",
    description: "Included in a payout batch and awaiting admin approval/payment.",
    action: "Wait for admin to approve and mark as paid.",
  },
  paid: {
    title: "Paid",
    description: "Payout completed and transferred to your account.",
    action: "Completed.",
  },
  reversed: {
    title: "Reversed/Clawback",
    description: "Payment was refunded/reversed. If paid, a clawback was applied to future payouts.",
    action: "No action needed.",
  },
  rejected: {
    title: "Rejected",
    description: "Commission rejected by admin.",
    action: "Contact admin for details if needed.",
  },
};

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function commissionEligibleDate(commission, holdDays) {
  return new Date(
    new Date(commission.createdAt).getTime() + holdDays * 24 * 60 * 60 * 1000,
  ).toLocaleDateString("en-IN");
}

/** What a commission's status means and how its amount was worked out. */
function CommissionDetail({ commission, holdDays }) {
  const info = STATUS_INFO[commission.status];

  return (
    <div className="space-y-2 text-sm">
      <div className="font-medium text-foreground">
        {info?.title || commission.status}
      </div>

      <p className="text-muted-foreground">{info?.description}</p>

      <p className="text-muted-foreground">
        <span className="font-medium">Next step:</span> {info?.action}
      </p>

      {commission.status === "pending" ? (
        <p className="text-muted-foreground">
          <span className="font-medium">Tip:</span> Commissions qualify after{" "}
          <span className="font-semibold">
            {holdDays} day{holdDays === 1 ? "" : "s"}
          </span>{" "}
          hold period set by admin. Created on{" "}
          {new Date(commission.createdAt).toLocaleDateString("en-IN")}, it will
          become eligible around{" "}
          <span className="font-semibold">
            {commissionEligibleDate(commission, holdDays)}
          </span>
          . Once qualified, it appears as Available and goes into the next payout
          batch.
        </p>
      ) : null}

      <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
        <div>Rate: {(Number(commission.rate || 0) * 100).toFixed(0)}%</div>
        <div>Gross: {inr(commission.grossAmount)}</div>
        <div>Created: {new Date(commission.createdAt).toLocaleString("en-IN")}</div>
        {commission.qualifiedAt ? (
          <div>Qualified: {new Date(commission.qualifiedAt).toLocaleString("en-IN")}</div>
        ) : null}
        {commission.paidAt ? (
          <div>Paid: {new Date(commission.paidAt).toLocaleString("en-IN")}</div>
        ) : null}
        {commission.payoutId ? <div>Payout ID: {commission.payoutId}</div> : null}
      </div>
    </div>
  );
}

function CommissionStatus({ status }) {
  return (
    <StatusBadge tone={STATUS_TONES[status]} className="capitalize">
      {status}
    </StatusBadge>
  );
}

function Amount({ value }) {
  return <span className={`font-semibold ${value < 0 ? "text-danger" : "text-foreground"}`}>{inr(value)}</span>;
}

/** The phone card: shorter than the standard one, so more commissions fit on a screen. */
function CommissionCard(commission) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground">{commission.tenantName || "-"}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {new Date(commission.createdAt).toLocaleDateString("en-IN")} · {commission.typeLabel}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Amount value={commission.amount} />
        <CommissionStatus status={commission.status} />
      </div>
    </div>
  );
}

const columns = [
  {
    key: "merchant",
    header: "Merchant",
    cell: (commission) => <span className="font-medium text-foreground">{commission.tenantName || "-"}</span>,
  },
  { key: "date", header: "Date", cell: (commission) => new Date(commission.createdAt).toLocaleDateString("en-IN") },
  { key: "type", header: "Type", cell: (commission) => commission.typeLabel },
  {
    key: "source",
    header: "Source",
    cell: (commission) => <span className="capitalize">{String(commission.sourceType || "").replace("_", " ")}</span>,
  },
  {
    key: "amount",
    header: "Amount",
    cell: (commission) => <Amount value={commission.amount} />,
  },
  { key: "status", header: "Status", cell: (commission) => <CommissionStatus status={commission.status} /> },
];

export default function PartnerEarningsPage() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("all");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      const result = await partnerApi("earnings", {
        query: { status: status === "all" ? undefined : status },
      });

      setData(result);
    } catch (err) {
      setError(err?.message || "Unable to load earnings.");
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = data?.totals;
  const commissions = data?.commissions || [];
  const holdDays = Number(data?.settings?.qualificationHoldDays || 7);
  const { pageRows, pagination } = useClientPagination(commissions, status);

  return (
    <div>
      <PageHeader title="Earnings" description="Every commission you have earned, and where it stands." />

      {totals && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard large label="Pending" value={inr(totals.pending)} />
          <StatCard large label="Available" value={inr(totals.available)} />
          <StatCard large label="Paid" value={inr(totals.paid)} />
          <StatCard large label="Total earned" value={inr(totals.earned)} />
        </div>
      )}

      <SelectField
        ariaLabel="Status"
        value={status}
        onChange={setStatus}
        options={STATUS_OPTIONS}
        className="mb-4 sm:max-w-56"
      />

      <DataList
        columns={columns}
        renderCard={CommissionCard}
        rows={error ? [] : pageRows}
        loading={!data && !error}
        error={error}
        onRowClick={setSelected}
        pagination={error ? undefined : pagination}
        itemLabel="commissions"
        empty={{ icon: Wallet, title: status === "all" ? "No commissions yet" : "No commissions with this status" }}
      />

      {selected && (
        <Modal
          title={selected.tenantName || "Commission"}
          description={`${selected.typeLabel} · ${inr(selected.amount)}`}
          footer={null}
          maxWidth="max-w-lg"
          onClose={() => setSelected(null)}
        >
          <CommissionDetail commission={selected} holdDays={holdDays} />
        </Modal>
      )}
    </div>
  );
}
