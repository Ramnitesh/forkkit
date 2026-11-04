"use client";

import { useEffect, useState } from "react";

import {
  ArrowLeft,
  Clock3,
  Expand,
  History,
  PauseCircle,
  Plus,
  Shrink,
  Store,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatClock, greeting } from "@/components/pos/shared/pos-utils";

export default function PosHeader({
  businessName,
  userName,
  heldCount = 0,
  fullscreen = false,
  activityEnabled = false,
  onExit,
  onNewOrder,
  onHeldOrders,
  onActivity,
  onToggleFullscreen,
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);

    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 shrink-0 rounded-xl text-slate-600"
        onClick={onExit}
        aria-label="Back to orders"
      >
        <ArrowLeft className="h-5 w-5" />
      </Button>

      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
          <Store className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {businessName || "Point of Sale"}
            </h1>
            <span className="hidden rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700 sm:inline-flex">
              POS
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-500">
            {greeting(now)}, {userName || "there"}
          </p>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <div className="mr-1 hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Online
        </div>

        {activityEnabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 rounded-xl"
            onClick={onActivity}
            aria-label="Order activity history"
            title="Order activity history"
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Activity</span>
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 rounded-xl"
          onClick={onHeldOrders}
        >
          <PauseCircle className="h-4 w-4" />
          <span className="hidden sm:inline">Held</span>
          {heldCount > 0 && (
            <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">
              {heldCount}
            </span>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 rounded-xl"
          onClick={onNewOrder}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New</span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-9 w-9 rounded-xl text-slate-500 sm:inline-flex"
          onClick={onToggleFullscreen}
          aria-label="Toggle fullscreen"
        >
          {fullscreen ? (
            <Shrink className="h-4 w-4" />
          ) : (
            <Expand className="h-4 w-4" />
          )}
        </Button>

        <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-500 lg:flex">
          <Clock3 className="h-3.5 w-3.5" />
          {formatClock(now)}
        </div>
      </div>
    </header>
  );
}
