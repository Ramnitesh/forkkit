"use client";

import { useState, useCallback, useEffect } from "react";
import { toast } from "sonner";

export function useFeatureCatalog() {
  const [features, setFeatures] = useState([]);

  const [pendingRequest, setPendingRequest] = useState(null);

  const [loading, setLoading] = useState(true);

  /*
   * Load the catalog joined with this tenant's activation rows. The
   * server returns each feature's `state` (active / pending / expired /
   * deactivated / available) and its `activation` row (startedAt,
   * expiresAt, amount, paymentRef) - which is what the cards and the
   * "purchased / expires" badge render from.
   */
  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/features", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load features");

      setFeatures(Array.isArray(payload.features) ? payload.features : []);
      const pendingRequests = Array.isArray(payload.pendingRequests)
        ? payload.pendingRequests
        : payload.pendingRequest
          ? [payload.pendingRequest]
          : [];
      const pendingFeatureMap = new Map();
      pendingRequests.forEach((request) => {
        (request.featureKeys || []).forEach((key, index) => {
          pendingFeatureMap.set(
            key,
            request.featureLabels?.[index] || key,
          );
        });
      });
      setPendingRequest(
        pendingRequests.length
          ? {
              id: pendingRequests.map((request) => request.id).join(","),
              amount: pendingRequests.reduce(
                (sum, request) => sum + Number(request.amount || 0),
                0,
              ),
              featureKeys: [...pendingFeatureMap.keys()],
              featureLabels: [...pendingFeatureMap.values()],
              requestCount: pendingRequests.length,
              submittedAt: pendingRequests[0].submittedAt,
              status: "pending",
            }
          : null,
      );
    } catch (error) {
      setFeatures([]);
      setPendingRequest(null);
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { features, pendingRequest, loading, load };
}
