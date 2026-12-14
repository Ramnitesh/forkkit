"use client";

import { useCallback, useEffect, useState } from "react";

import PageHeader from "@/components/common/page-header";
import ErrorAlert from "@/components/common/error-alert";
import FilterChips from "@/components/common/filter-chips";
import AppPagination from "@/components/ui/app-pagination";
import { Card } from "@/components/ui/card";
import AuditLogTable from "@/components/platform/ui/AuditLogTable";
import { platformApi } from "@/components/platform/ui/platformApi";

const FILTERS = [
  { value: "", label: "All activity" },
  { value: "tenant.suspend", label: "Suspensions" },
  { value: "tenant.restore", label: "Restores" },
  { value: "feature.update", label: "Price edits" },
  { value: "feature.availability", label: "Availability" },
  { value: "feature.grant", label: "Grants" },
  { value: "feature.revoke", label: "Revokes" },
  { value: "feature.payment.approved", label: "Payments approved" },
  { value: "feature.payment.rejected", label: "Payments rejected" },
];

const PAGE_SIZE = 50;

export default function PlatformAuditLogPage() {
  const [entries, setEntries] = useState([]);

  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadLog = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        setError("");

        const data = await platformApi("audit-log", {
          query: {
            /* `type`, not `action` - see the route's note. */
            type: action || undefined,
            limit: PAGE_SIZE,
            offset,
          },
        });

        setEntries(data.entries || []);
        setTotal(Number(data.total || 0));
      } catch (err) {
        console.error("Audit log load error:", err);

        setError(err?.message || "Unable to load the audit log.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [action, offset],
  );

  useEffect(() => {
    loadLog();
  }, [loadLog]);

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Activity Log"
        description="Every price change, suspension and feature grant, with who did it"
        onRefresh={() => loadLog(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <FilterChips
        label="Activity type"
        className="mb-4"
        value={action}
        onChange={(value) => {
          setOffset(0);
          setAction(value);
        }}
        options={FILTERS.map((filter) => [filter.value, filter.label])}
      />

      <AuditLogTable
        entries={entries}
        loading={loading}
        onRefresh={() => loadLog(false)}
      />

      {total > 0 && (
        <Card className="mt-4 overflow-hidden shadow-none">
          <AppPagination
            page={Math.floor(offset / PAGE_SIZE) + 1}
            totalPages={Math.ceil(total / PAGE_SIZE)}
            totalItems={total}
            pageSize={PAGE_SIZE}
            onPageChange={(page) => setOffset((page - 1) * PAGE_SIZE)}
            itemLabel="entries"
            alwaysShow
            className="border-t-0"
          />
        </Card>
      )}
    </main>
  );
}
