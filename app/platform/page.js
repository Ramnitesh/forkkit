"use client";

import { useCallback, useEffect, useState } from "react";

import EmptyState from "@/components/common/empty-state";
import ErrorAlert from "@/components/common/error-alert";
import PageHeader from "@/components/common/page-header";
import PageSkeleton from "@/components/common/page-skeleton";
import DashboardView from "@/components/platform/dashboard/DashboardView";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function PlatformPage() {
  const [dashboard, setDashboard] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const data = await platformApi("dashboard");

      setDashboard(data.dashboard || null);
    } catch (err) {
      console.error("Platform dashboard error:", err);

      setError(err?.message || "Unable to load platform dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <PageSkeleton />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Platform Dashboard"
        description="Manage your Indocia platform"
        onRefresh={() => loadDashboard(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      {!dashboard ? (
        <EmptyState title="Dashboard data is unavailable." />
      ) : (
        <DashboardView dashboard={dashboard} />
      )}
    </main>
  );
}
