"use client";

/* The usage history of a shared group's current term, loaded when its tab is opened. */

import { useEffect, useState } from "react";
import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import { UsageList } from "./usage-tabs";
import PaymentHistory from "./payment-history";

/* view: "usage" (the default) or "payments" - the same loaded term, shown as its uses or its payments. */
export default function GroupUsage({ membershipId, orderDetailsHref, view = "usage" }) {
  const [usage, setUsage] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!membershipId) return undefined;
    let cancelled = false;
    setUsage(null);
    setError("");

    (async () => {
      try {
        const token = localStorage.getItem("indocia-token");
        const res = await fetch(`/api/business/membership/usage?membershipId=${encodeURIComponent(membershipId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Failed to load usage");
        if (!cancelled) setUsage(payload);
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [membershipId]);

  if (error) return <ErrorAlert>{error}</ErrorAlert>;
  if (!usage) return <ListSkeleton />;
  if (view === "payments") return <PaymentHistory usage={usage} />;
  return <UsageList usage={usage} orderDetailsHref={orderDetailsHref} balanceLabel="Group credit balance" />;
}
