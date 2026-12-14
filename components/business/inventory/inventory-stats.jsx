"use client";

import { AlertTriangle, Boxes, CalendarClock, CalendarX2, CheckCircle2, XCircle } from "lucide-react";
import StatCard from "@/components/common/stat-card";

/* The same window the server uses for its "expiring soon" alert. */
const EXPIRY_SOON_DAYS = 7;

const isExpiringSoon = (item) =>
  item.daysToExpiry !== null && item.daysToExpiry >= 0 && item.daysToExpiry <= EXPIRY_SOON_DAYS;

/* One card each; pressing a card shows only its items. "all" has no test. */
const STATS = [
  { key: "all", icon: Boxes, label: "Items", short: "Items" },
  { key: "ok", icon: CheckCircle2, label: "In Stock", short: "In", test: (item) => item.status === "ok" },
  { key: "low", icon: AlertTriangle, label: "Low Stock", short: "Low", test: (item) => item.status === "low" },
  { key: "out", icon: XCircle, label: "Out of Stock", short: "Out", test: (item) => item.status === "out" },
  { key: "expiring", icon: CalendarClock, label: "Expiring in 7 days", short: "Expiring", test: isExpiringSoon },
  { key: "expired", icon: CalendarX2, label: "Expired", short: "Expired", test: (item) => item.status === "expired" },
];

export function filterInventory(items, filter) {
  const stat = STATS.find((entry) => entry.key === filter);
  return stat?.test ? items.filter(stat.test) : items;
}

export function InventoryStats({ items, filter, setFilter }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
      {STATS.map(({ key, icon, label, short }) => (
        <button
          key={key}
          type="button"
          onClick={() => setFilter((current) => (current === key ? "all" : key))}
          aria-pressed={filter === key}
          className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <StatCard
            icon={icon}
            labelTitle={label}
            label={
              <>
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </>
            }
            value={filterInventory(items, key).length}
            className={`h-full transition-colors ${
              filter === key && key !== "all" ? "border-primary ring-1 ring-primary" : "hover:border-primary/40"
            }`}
          />
        </button>
      ))}
    </div>
  );
}
