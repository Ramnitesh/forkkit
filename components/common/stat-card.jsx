import { Card } from "@/components/ui/card";

/*
 * Shared stat tile. Labels stay readable on small screens,
 * values wrap instead of being clipped, and the card height follows content.
 */
export default function StatCard({
  icon: Icon,
  label,
  labelTitle,
  value,
  className = "",
  large = false,
  hint,
  valueClassName = "",
  onClick,
  active = false,
  action = null,
}) {
  const displayValue =
    value === null || value === undefined || value === "" ? "0" : String(value);
  const resolvedLabelTitle =
    labelTitle || (typeof label === "string" ? label : undefined);

  const card = (
    <Card
      className={`w-full overflow-hidden border-border bg-card p-2.5 shadow-none sm:p-3 ${
        active ? "border-primary ring-2 ring-primary/30" : ""
      } ${onClick ? "transition hover:border-primary/40" : ""} ${className}`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {Icon ? (
          <Icon className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" />
        ) : null}
        <p
          className={`min-w-0 text-[11px] font-bold leading-tight text-neutral-700 sm:text-xs ${large ? "" : "truncate"}`}
          title={resolvedLabelTitle}
        >
          {label}
        </p>
      </div>

      <div className="mt-1 flex min-w-0 items-center justify-between gap-2">
      <p
        className={`${
          large
            ? "min-w-0 break-words text-2xl font-semibold tabular-nums"
            : "min-w-0 break-words text-[10px] font-medium leading-tight tabular-nums sm:text-[11px]"
        } ${valueClassName || "text-foreground"}`}
        title={displayValue}
      >
        {displayValue}
      </p>
      {action}
      </div>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );

  /* A clickable tile (a filter) is a real button, so the keyboard reaches it. */
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {card}
    </button>
  ) : (
    card
  );
}
