"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Landmark } from "lucide-react";

import DataList from "@/components/common/data-list";
import ErrorAlert from "@/components/common/error-alert";
import FilterChips from "@/components/common/filter-chips";
import PageHeader from "@/components/common/page-header";
import StatCard from "@/components/common/stat-card";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { platformApi } from "@/components/platform/ui/platformApi";

const STATES = {
  pending: ["info", "In progress"],
  submitted: ["warning", "Under review"],
  active: ["success", "Approved"],
  rejected: ["danger", "Not approved"],
  suspended: ["danger", "Suspended"],
};

const FILTERS = [
  ["", "All"],
  ["pending", "In progress"],
  ["submitted", "Under review"],
  ["active", "Approved"],
  ["rejected", "Not approved"],
];

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

export default function PlatformCashfreePage() {
  const [data, setData] = useState({ rows: [], summary: {} });
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setData(await platformApi("cashfree-onboarding"));
    } catch (e) {
      setError(e?.message || "Unable to load Cashfree sign-ups.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(
    () => (filter ? data.rows.filter((row) => row.state === filter) : data.rows),
    [data.rows, filter],
  );

  const { pageRows, pagination } = useClientPagination(rows, filter);
  const { summary } = data;

  const columns = [
    {
      key: "business",
      header: "Business",
      cell: (row) => (
        <div className="min-w-0">
          <div className="font-semibold text-foreground">{row.name || row.id}</div>
          <div className="text-xs text-muted-foreground">{row.email || row.phone || row.slug}</div>
        </div>
      ),
    },
    {
      key: "state",
      header: "Cashfree account",
      cell: (row) => {
        const [tone, label] = STATES[row.state] || ["neutral", row.state];

        return <StatusBadge tone={tone}>{label}</StatusBadge>;
      },
    },
    {
      key: "keys",
      header: "Payments",
      cell: (row) =>
        row.keysConnected ? (
          <StatusBadge tone="success">Keys connected ({row.environment})</StatusBadge>
        ) : (
          <span className="text-muted-foreground">Not connected</span>
        ),
    },
    {
      key: "month",
      header: "Online payments this month",
      className: "text-right",
      cell: (row) =>
        row.paidOrdersThisMonth > 0
          ? `${row.paidOrdersThisMonth} · ${rupees(row.paidTotalThisMonth)}`
          : "None",
    },
    {
      key: "signedUp",
      header: "Signed up",
      cell: (row) => new Date(row.signedUpAt).toLocaleDateString("en-IN"),
    },
  ];

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Cashfree Sign-ups"
        description="Businesses that created a Cashfree account through Indocia's partner programme"
        onRefresh={load}
        refreshing={loading}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Signed up" value={summary.total} />
        <StatCard label="Approved" value={summary.active} />
        <StatCard label="Keys connected" value={summary.keysConnected} />
        <StatCard
          label="Transacting this month"
          value={summary.transactingThisMonth}
          hint="Cashfree pays commission only when 5 or more referrals transact in a month"
        />
      </div>

      <FilterChips label="Status" className="mb-4" value={filter} onChange={setFilter} options={FILTERS} />

      <DataList
        columns={columns}
        rows={pageRows}
        loading={loading}
        pagination={pagination}
        itemLabel="businesses"
        empty={{
          icon: Landmark,
          title: "No sign-ups yet",
          description: "Businesses appear here after they start a Cashfree sign-up from Settings.",
        }}
      />
    </main>
  );
}
