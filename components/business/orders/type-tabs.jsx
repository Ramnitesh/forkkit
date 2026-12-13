"use client";

import { LayoutGrid, ShoppingBag, CalendarDays, Armchair, RefreshCw } from "lucide-react";

export function TypeTabs({
  scopeTotal,
  access,
  orderLabel,
  typeCounts,
  isSalon,
  resourcesEnabled,
  resourceList,
  typeFilter,
  setTypeFilter,
  loading,
  refreshing,
  loadOrders,
}) {
  return (
    <nav className="flex flex-col gap-2 border-b border-border/80 pb-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="-mx-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:gap-2 sm:px-0">
        {[
          {
            key: "all",
            label: "All",
            count: scopeTotal,
            icon: LayoutGrid,
          },
          ...(access.hasOrders
            ? [
                {
                  key: "order",
                  label: orderLabel,
                  count: typeCounts.order,
                  icon: ShoppingBag,
                },
              ]
            : []),
          ...(access.bookingAvailable
            ? [
                {
                  key: "booking",
                  label: isSalon ? "Appointments" : "Bookings",
                  count: typeCounts.booking,
                  icon: CalendarDays,
                },
              ]
            : []),
          ...(resourcesEnabled || resourceList.length > 0
            ? [
                {
                  key: "resource",
                  label: "Resources",
                  count: resourceList.length,
                  icon: Armchair,
                },
              ]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = typeFilter === tab.key;

          return (
            <button
              key={tab.key}
              onClick={() => setTypeFilter(tab.key)}
              className={`flex shrink-0 flex-col items-center justify-center gap-1 border-b-2 px-3 py-2 text-[12px] transition-all sm:flex-row sm:gap-2 sm:px-3.5 sm:py-2.5 sm:text-sm ${
                isActive
                  ? tab.key === "booking" || tab.key === "order"
                    ? "border-info font-bold text-info"
                    : "border-border text-foreground"
                  : "border-transparent font-semibold text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                <Icon className={`h-4 w-4 ${isActive ? "" : "opacity-70"}`} />
                {tab.count !== null && (
                  <span
                    className={`absolute -right-1.5 -top-1 flex min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-[14px] ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {loading ? "…" : tab.count}
                  </span>
                )}
              </span>

              <span className="flex items-center gap-1 whitespace-nowrap">
                {tab.label}
                {tab.key === "all" && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (!refreshing) loadOrders(false);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        if (!refreshing) loadOrders(false);
                      }
                    }}
                    aria-label="Refresh records"
                    title="Refresh records"
                    className={`ml-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition hover:bg-muted ${
                      refreshing ? "cursor-wait" : ""
                    }`}
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${
                        refreshing
                          ? "animate-spin text-primary"
                          : "text-muted-foreground"
                      }`}
                    />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
