"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { today } from "@/components/business/team/constants";
import { token } from "@/components/business/team/helpers";

export default function useAttendanceHistory() {
  /* attendance history */
  const [history, setHistory] = useState(null);
  const [historyUser, setHistoryUser] = useState("");
  const [historyFrom, setHistoryFrom] = useState(today());
  const [historyTo, setHistoryTo] = useState(today());
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);

    try {
      const params = new URLSearchParams({
        from: historyFrom,
        to: historyTo,
      });

      if (historyUser) params.set("userId", historyUser);

      const res = await fetch(`/api/business/staff/attendance?${params}`, {
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load history");

      setHistory(payload.records || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyFrom, historyTo, historyUser]);

  // Loads on page load and again whenever a filter changes.
  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return {
    history,
    historyUser,
    setHistoryUser,
    historyFrom,
    setHistoryFrom,
    historyTo,
    setHistoryTo,
    loadingHistory,
    loadHistory,
  };
}
