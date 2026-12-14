import { TrendingUp, TrendingDown } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function RevenueOverview({
  stats,
  labels,
  revenuePeriod,
  setRevenuePeriod,
  revenuePeriods,
  revenueComparison,
  revenueMetrics,
  revenuePeriodLabel,
}) {
  return (
    <Card className="mb-3 w-full rounded-xl p-2.5 shadow-none sm:p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-bold leading-4 text-neutral-700 sm:text-xs">
            Overview • {revenuePeriodLabel}
          </div>
          <div className="truncate text-[9px] leading-4 text-muted-foreground sm:text-[10px]">
            {revenueComparison
              ? `vs ${revenueComparison.label}`
              : `${stats.orders} total ${labels.secondStat.toLowerCase()}`}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-lg bg-muted/40 p-0.5">
          {revenuePeriods.map((period) => (
            <button
              key={period.key}
              type="button"
              onClick={() => setRevenuePeriod(period.key)}
              className={`rounded-md px-2 py-1 text-[9px] font-semibold transition-colors sm:px-2.5 sm:text-[10px] ${
                revenuePeriod === period.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {period.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`mt-2 grid gap-1.5 sm:gap-2 ${
          revenueMetrics.length === 2 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {revenueMetrics.map(({ key, icon: Icon, label, value, delta }) => (
          <div
            key={key}
            className="min-w-0 rounded-lg border bg-muted/20 px-2 py-1.5 sm:px-2.5 sm:py-2"
          >
            <div className="flex items-center gap-1 text-[9px] font-medium leading-4 text-muted-foreground sm:text-[10px]">
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{label}</span>
            </div>

            <div className="mt-0.5 truncate text-[11px] font-bold leading-5 text-foreground sm:text-sm">
              {value}
            </div>

            {delta === null ? (
              <div className="mt-0.5 text-[9px] leading-4 text-muted-foreground sm:text-[10px]">
                —
              </div>
            ) : (
              <span
                className={`mt-0.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${
                  delta >= 0
                    ? "bg-success-surface text-success"
                    : "bg-danger-surface text-danger"
                }`}
              >
                {delta >= 0 ? (
                  <TrendingUp className="h-2.5 w-2.5" />
                ) : (
                  <TrendingDown className="h-2.5 w-2.5" />
                )}
                {Math.abs(delta).toFixed(0)}%
              </span>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
