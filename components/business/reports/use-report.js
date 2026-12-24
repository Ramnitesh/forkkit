"use client";

import { useEffect, useState } from "react";
import { useOutletStore } from "@/lib/business/outlet-context";

/* One report for a date range ({ from, to } and the outlet picked in the header. */
export function useReport(type, range) {
  const outletId = useOutletStore((state) => state.outletId);
  const [state, setState] = useState({ data: null, loading: true, error: "" });

  useEffect(() => {
    let active = true;
    const { from, to } = range || {};
    const params = new URLSearchParams({ type });

    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (outletId && outletId !== "all") params.set("outletId", outletId);

    setState((previous) => ({ ...previous, loading: true, error: "" }));

    fetch(`/api/business/reports?${params}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}` },
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Failed to load the report");
        return body;
      })
      .then((data) => active && setState({ data, loading: false, error: "" }))
      .catch((error) => active && setState({ data: null, loading: false, error: error.message }));

    return () => {
      active = false;
    };
  }, [type, range?.from, range?.to, outletId]);

  return state;
}
