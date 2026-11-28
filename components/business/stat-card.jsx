import { Card } from "@/components/ui/card";

/*
 * Shared stat tile for business pages. Long values shrink on small screens and
 * wrap instead of being clipped, so the full number stays visible even in the
 * narrow 5-up mobile grid.
 */
export default function StatCard({
  icon: Icon,
  label,
  labelTitle,
  value,
  className = "",
}) {
  const displayValue =
    value === null || value === undefined || value === "" ? "0" : String(value);
  const resolvedLabelTitle =
    labelTitle || (typeof label === "string" ? label : undefined);

  return (
    <Card
      className={`min-h-[82px] min-w-0 overflow-hidden border-border bg-card p-2.5 shadow-none sm:min-h-[96px] sm:p-4 ${className}`}
    >
      <div className="flex min-h-5 min-w-0 items-center gap-1.5">
        {Icon ? (
          <Icon className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" />
        ) : null}
        <p
          className="min-w-0 truncate text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground sm:text-[11px]"
          title={resolvedLabelTitle}
        >
          {label}
        </p>
      </div>

      <p
        className="mt-1.5 min-w-0 break-words text-[clamp(0.75rem,2.6vw,1.875rem)] font-bold leading-tight text-foreground tabular-nums sm:mt-2 sm:text-3xl"
        title={displayValue}
      >
        {displayValue}
      </p>
    </Card>
  );
}
