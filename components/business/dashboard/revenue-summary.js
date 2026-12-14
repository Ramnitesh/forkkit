import { ClipboardList, IndianRupee, CalendarClock } from "lucide-react";
import { inr } from "@/components/business/dashboard/format";

export function getRevenueSummary({
  stats,
  overview,
  revenuePeriod,
  hasModule,
  labels,
}) {
  const revenueByPeriod = (period) =>
    typeof stats.revenue === "object" && stats.revenue !== null
      ? Number(stats.revenue?.[period] || 0)
      : Number(stats.revenue || 0);

  const revenuePeriods = [
    { key: "today", label: "Today" },
    { key: "week", label: "7 days" },
    { key: "month", label: "Month" },
    { key: "all", label: "All" },
  ];

  const revenueValue = inr(revenueByPeriod(revenuePeriod));

  const recordPeriodCounts = overview.recordCounts?.[revenuePeriod] || {
    orders: 0,
    bookings: 0,
  };

  const revenueComparison = {
    today: { previous: "yesterday", label: "yesterday" },
    week: { previous: "prevWeek", label: "previous 7 days" },
    month: { previous: "lastMonth", label: "last month" },
  }[revenuePeriod];

  const revenuePrevious = revenueComparison
    ? revenueByPeriod(revenueComparison.previous)
    : 0;

  const revenueDelta =
    revenueComparison && revenuePrevious > 0
      ? ((revenueByPeriod(revenuePeriod) - revenuePrevious) / revenuePrevious) *
        100
      : null;

  const recordDelta = (kind) => {
    if (!revenueComparison) return null;

    const previous = Number(
      overview.recordCounts?.previous?.[revenuePeriod]?.[kind] || 0,
    );

    return previous > 0
      ? ((Number(recordPeriodCounts[kind] || 0) - previous) / previous) * 100
      : null;
  };

  const revenueMetrics = [
    {
      key: "revenue",
      icon: IndianRupee,
      label: "Revenue",
      value: revenueValue,
      delta: revenueDelta,
    },
    {
      key: "orders",
      icon: ClipboardList,
      label: "Orders",
      value: Number(recordPeriodCounts.orders || 0),
      delta: recordDelta("orders"),
    },
    ...(hasModule("bookings")
      ? [
          {
            key: "bookings",
            icon: CalendarClock,
            label: labels.bookingRecords,
            value: Number(recordPeriodCounts.bookings || 0),
            delta: recordDelta("bookings"),
          },
        ]
      : []),
  ];

  const revenuePeriodLabel =
    revenuePeriods.find((period) => period.key === revenuePeriod)?.label ||
    "Revenue";

  return {
    revenuePeriods,
    revenueComparison,
    revenueMetrics,
    revenuePeriodLabel,
  };
}
