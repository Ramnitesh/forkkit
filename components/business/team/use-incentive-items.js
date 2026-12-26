"use client";

import { useEffect, useState } from "react";
import { token } from "@/components/business/team/helpers";

/* The products, services and categories an incentive can be limited to or set on. null while loading. */
export default function useIncentiveItems() {
  const [items, setItems] = useState(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/business/team/incentive-items", { headers: { Authorization: `Bearer ${token()}` } })
      .then((res) => (res.ok ? res.json() : { products: [], categories: [] }))
      .then((data) => !cancelled && setItems(data))
      .catch(() => !cancelled && setItems({ products: [], categories: [] }));

    return () => {
      cancelled = true;
    };
  }, []);

  return items;
}
