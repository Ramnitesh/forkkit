"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";

/* The page's refresh, beside the page name. It spins until the page's reload settles. */
export default function RefreshButton({ refreshAction }) {
  const [refreshing, setRefreshing] = useState(false);

  if (!refreshAction) return null;

  const refresh = async () => {
    setRefreshing(true);

    try {
      await refreshAction.onClick();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={refresh}
      disabled={refreshing}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-60"
      title="Refresh"
      aria-label="Refresh"
    >
      <RefreshCw className={`h-[17px] w-[17px] ${refreshing ? "animate-spin" : ""}`} />
    </button>
  );
}
