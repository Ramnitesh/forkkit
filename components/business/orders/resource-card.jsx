"use client";

import { CalendarDays, ChevronRight, Clock } from "lucide-react";

export function ResourceCard({
  openResourceBookings,
  resource,
  isSelected,
  isUnmapped,
  isVacated,
  isInUse,
  Icon,
  meta,
  todayCount,
  resourceAmenities,
  live,
  hasVacateTime,
  vacateTimeLabel,
  vacateTime,
}) {
  return (
    <button
      type="button"
      onClick={() => openResourceBookings(resource)}
      aria-expanded={isSelected}
      className="flex flex-1 flex-col px-3 pt-2 text-left"
    >
      <div
        className={`-mx-3 -mt-2 flex items-center gap-2 border-b px-3 py-2 ${
          isUnmapped
            ? "border-warning/30 bg-warning-surface"
            : isVacated
              ? "border-primary/20 bg-warning"
              : isInUse
                ? "border-info/30 bg-info-surface"
                : "border-border bg-muted/70"
        }`}
      >
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            isUnmapped
              ? "bg-warning text-primary-foreground"
              : isVacated
                ? "bg-primary text-primary-foreground"
                : isInUse
                  ? "bg-info text-primary-foreground"
                  : resource.isActive === false
                    ? "bg-muted text-muted-foreground/60"
                    : "bg-muted text-foreground"
          }`}
        >
          <Icon className="h-4 w-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`truncate text-[13px] font-semibold ${
                isUnmapped
                  ? "text-warning-foreground"
                  : isVacated
                    ? "text-warning-foreground"
                    : isInUse
                      ? "text-info-foreground"
                      : "text-foreground"
              }`}
            >
              {resource.name}
            </span>

            {resource.isActive === false && (
              <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                Inactive
              </span>
            )}
          </div>

          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10px] text-muted-foreground">
            <span className="truncate">
              {meta.label}
              {resource.zone ? ` · ${resource.zone}` : ""}
              {Number(resource.capacity) > 0
                ? ` · ${resource.capacity} seat${
                    Number(resource.capacity) === 1
                      ? ""
                      : "s"
                  }`
                : ""}
              {Number(resource.stockQty) > 1
                ? ` · ${resource.stockQty} units`
                : ""}
            </span>
          </div>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isUnmapped
              ? "bg-warning text-warning-foreground"
              : isVacated
                ? "bg-warning text-warning-foreground"
                : isInUse
                  ? "bg-info text-info-foreground"
                  : "bg-card text-foreground"
          }`}
          title={`${todayCount} booking${
            todayCount === 1 ? "" : "s"
          } today`}
        >
          <CalendarDays className="h-3 w-3" />
          {todayCount}
        </span>

        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
      </div>

      {resourceAmenities.length > 0 && (
        <div className="mt-1.5 flex min-w-0 items-center gap-1 overflow-hidden">
          {resourceAmenities
            .slice(0, 2)
            .map((amenity) => (
              <span
                key={amenity}
                className="max-w-[42%] truncate rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium text-foreground"
              >
                {amenity}
              </span>
            ))}
          {resourceAmenities.length > 2 && (
            <span className="shrink-0 text-[9px] font-medium text-muted-foreground">
              +{resourceAmenities.length - 2}
            </span>
          )}
        </div>
      )}

      <div className="mt-1.5 flex min-w-0 items-center gap-2 border-b border-[#e6eefb] pb-1.5">
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
            isUnmapped
              ? "border-warning bg-warning-surface text-warning-foreground"
              : isVacated
                ? "border-primary/30 bg-primary/10 text-warning-foreground"
                : live.badge
          }`}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              isUnmapped
                ? "bg-warning-surface0"
                : isVacated
                  ? "bg-primary/50"
                  : live.dot
            }`}
          />
          {live.label}
        </span>

        {live.detail &&
          (hasVacateTime ? (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-primary-foreground shadow-none ${
                isUnmapped
                  ? "border-warning bg-warning-surface text-warning-foreground"
                  : isVacated
                    ? "border-primary/30 bg-primary"
                    : "border-info bg-info"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span className="text-[9px] font-bold uppercase tracking-wide">
                {vacateTimeLabel}
              </span>
              <span className="rounded bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                {vacateTime}
              </span>
            </span>
          ) : (
            <span className="truncate text-[10px] font-medium text-muted-foreground">
              {live.detail}
            </span>
          ))}
        {live.upcoming && (
          <span className="truncate text-[10px] font-medium text-muted-foreground">
            {live.upcoming}
          </span>
        )}
      </div>

      <div className="mt-1.5 flex min-h-5 items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1">
          {Number(resource.price || 0) > 0 ? (
            <>
              <span className="text-sm font-bold text-foreground">
                ₹
                {Number(resource.price).toLocaleString(
                  "en-IN",
                )}
              </span>
              <span className="text-[10px] text-muted-foreground">
                / night
              </span>
            </>
          ) : (
            <span className="text-xs font-semibold text-muted-foreground">
              No rate set
            </span>
          )}
        </div>
      </div>

      <div className="mb-2 mt-1 flex flex-wrap items-center gap-1">
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isUnmapped
              ? "border border-warning/30 bg-warning-surface/70 text-warning-foreground"
              : isVacated
                ? "bg-primary/10 text-warning-foreground"
                : isInUse
                  ? "bg-info-surface text-info-foreground"
                  : "bg-muted text-foreground"
          }`}
        >
          {resource.bookingsTotal || 0} booking
          {Number(resource.bookingsTotal) === 1
            ? ""
            : "s"}
        </span>
      </div>
    </button>
  );
}
