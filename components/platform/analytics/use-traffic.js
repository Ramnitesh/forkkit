"use client";

import { useCallback, useState } from "react";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function useTraffic({ dateFrom, dateTo, setError }) {
  const [traffic, setTraffic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTraffic = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");

      try {
        const result = await platformApi("analytics-traffic", {
          query: { from: dateFrom, to: dateTo },
        });

        setTraffic(result);
      } catch (err) {
        console.error("Traffic load error:", err);

        setError(err?.message || "Unable to load traffic analytics.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dateFrom, dateTo],
  );

  return {
    traffic,
    loading,
    refreshing,
    loadTraffic,
  };
}
