"use client";

import { RefreshCw } from "lucide-react";

export default function PlatformHeader({
  title,
  description = "Manage your Indocia platform",
  onRefresh,
  refreshing = false,
  action = null,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
          {title}
        </h1>

        <p className="text-sm text-slate-500 mt-1">{description}</p>
      </div>

      {(onRefresh || action) && (
        <div className="flex items-center gap-3">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border rounded-xl text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
