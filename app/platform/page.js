"use client";

import { useCallback, useEffect, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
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
    return <LoadingState />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Platform Dashboard"
        description="Manage your Indocia platform"
        onRefresh={() => loadDashboard(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!dashboard ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Dashboard data is unavailable.
        </div>
      ) : (
        <DashboardView dashboard={dashboard} />
      )}
    </main>
  );
}
