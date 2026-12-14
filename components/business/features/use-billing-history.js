"use client";

import { useState } from "react";
import { toast } from "sonner";

export function useBillingHistory() {
  const [billingHistory, setBillingHistory] = useState([]);

  const [billingHistoryOpen, setBillingHistoryOpen] = useState(false);

  const [billingHistoryLoading, setBillingHistoryLoading] = useState(false);

  const [billingHistoryError, setBillingHistoryError] = useState("");

  async function openBillingHistory() {
    setBillingHistoryOpen(true);
    setBillingHistoryLoading(true);
    setBillingHistoryError("");

    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch("/api/business/features?action=billing-history", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const payload = await res.json();

      if (!res.ok) {
        throw new Error(payload.error || "Failed to load billing history.");
      }

      setBillingHistory(Array.isArray(payload.history) ? payload.history : []);
    } catch (error) {
      const message = error.message || "Failed to load billing history.";
      setBillingHistoryError(message);
      toast.error(message);
    } finally {
      setBillingHistoryLoading(false);
    }
  }

  return {
    billingHistory,
    billingHistoryOpen,
    setBillingHistoryOpen,
    billingHistoryLoading,
    billingHistoryError,
    openBillingHistory,
  };
}
