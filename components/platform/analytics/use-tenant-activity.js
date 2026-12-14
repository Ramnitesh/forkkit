"use client";

import { useCallback, useEffect, useState } from "react";
import { platformApi } from "@/components/platform/ui/platformApi";
import { RECENT_LABELS } from "@/components/platform/analytics/constants";
import { saveCsv } from "@/components/platform/analytics/csv";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

export default function useTenantActivity({ dateFrom, dateTo, setError }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [appliedSearchTerm, setAppliedSearchTerm] = useState("");
  const [tenants, setTenants] = useState([]);
  const [recent, setRecent] = useState([]);
  const [selectedTenant, setSelectedTenant] = useState(null);
  const [exportingActivity, setExportingActivity] = useState(false);
  const [exportNotice, setExportNotice] = useState("");
  const typed = useDebouncedValue(searchTerm);
  const latest = useLatestRequest();

  useEffect(() => {
    setAppliedSearchTerm(typed.trim());
  }, [typed]);

  const loadTenants = useCallback(
    async (term) => {
      const isCurrent = latest();
      try {
        const result = await platformApi("analytics-tenants", {
          query: {
            query: term || undefined,
            from: dateFrom,
            to: dateTo,
            limit: 100,
          },
        });

        if (isCurrent()) setTenants(result.tenants || []);
      } catch (err) {
        console.error("Tenant activity load error:", err);

        setError(err?.message || "Unable to load tenant activity.");
      }
    },
    [dateFrom, dateTo],
  );

  const loadRecent = useCallback(async () => {
    try {
      const result = await platformApi("analytics-recent", {
        query: { limit: 12, from: dateFrom, to: dateTo },
      });

      setRecent(result.entries || []);
    } catch (err) {
      console.error("Recent activity load error:", err);
    }
  }, [dateFrom, dateTo]);

  const exportTenantActivity = async () => {
    setExportingActivity(true);
    setExportNotice("");
    try {
      const result = await platformApi("analytics-tenant-activity-export", {
        query: {
          from: dateFrom,
          to: dateTo,
          query: appliedSearchTerm || undefined,
        },
      });
      const rows = [
        [
          "Date",
          "Store",
          "Slug",
          "Actor",
          "Event",
          "Page",
          "Details",
          "Tenant ID",
          "Event ID",
        ],
        ...(result.entries || []).map((entry) => [
          entry.createdAt,
          entry.tenantName,
          entry.tenantSlug,
          entry.actorName,
          RECENT_LABELS[entry.eventType] || entry.eventType,
          entry.pagePath,
          entry.detail ? JSON.stringify(entry.detail) : "",
          entry.tenantId,
          entry.id,
        ]),
      ];
      saveCsv(`indocia-tenant-activity-${dateFrom}-to-${dateTo}.csv`, rows);
      if (result.truncated) {
        setExportNotice(
          "Export reached the 25,000 event limit. Narrow the date range to include all events.",
        );
      } else {
        setExportNotice(
          `${result.entries?.length || 0} activity events exported.`,
        );
      }
    } catch (err) {
      setError(err?.message || "Unable to export tenant activity.");
    } finally {
      setExportingActivity(false);
    }
  };

  const handleSearch = () => {
    setSelectedTenant(null);
    setAppliedSearchTerm(searchTerm.trim());
  };

  return {
    searchTerm,
    setSearchTerm,
    appliedSearchTerm,
    tenants,
    recent,
    selectedTenant,
    setSelectedTenant,
    exportingActivity,
    exportNotice,
    loadTenants,
    loadRecent,
    exportTenantActivity,
    handleSearch,
  };
}
