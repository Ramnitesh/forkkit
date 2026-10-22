"use client";

import { useCallback, useEffect, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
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

  const hasNext = offset + entries.length < total;

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Activity Log"
        description="Every price change, suspension and feature grant, with who did it"
        onRefresh={() => loadLog(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => {
              setOffset(0);
              setAction(filter.value);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              action === filter.value
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {filter.label}
          </button>
        ))}

        {total > 0 && (
          <span className="ml-auto text-xs text-slate-400">
            {total} {total === 1 ? "entry" : "entries"}
          </span>
        )}
      </div>

      <AuditLogTable
        entries={entries}
        loading={loading}
        onRefresh={() => loadLog(false)}
      />

      {total > PAGE_SIZE && (
        <div className="mt-6 flex items-center justify-between">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            className="h-10 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Previous
          </button>

          <span className="text-xs text-slate-400">
            {offset + 1}–{Math.min(offset + entries.length, total)} of {total}
          </span>

          <button
            type="button"
            disabled={!hasNext}
            onClick={() => setOffset(offset + PAGE_SIZE)}
            className="h-10 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </main>
  );
}
