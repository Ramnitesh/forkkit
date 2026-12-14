import { Card } from "@/components/ui/card";

/*
 * Shared stat tile for business pages. Labels stay readable on small screens,
 * values wrap instead of being clipped, and the card height follows content.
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
      className={`w-full overflow-hidden border-border bg-card p-2.5 shadow-none sm:p-3 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {Icon ? (
          <Icon className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" />
        ) : null}
        <p
          className="min-w-0 truncate text-[11px] font-bold leading-tight text-neutral-700 sm:text-xs"
          title={resolvedLabelTitle}
        >
          {label}
        </p>
      </div>

      <p
        className="mt-1 min-w-0 break-words text-[10px] font-medium leading-tight text-foreground tabular-nums sm:text-[11px]"
        title={displayValue}
      >
        {displayValue}
      </p>
    </Card>
  );
}
