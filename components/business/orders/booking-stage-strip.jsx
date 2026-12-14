"use client";

import { STAGE_THEMES, DEFAULT_STAGE_THEME, STAGE_HINTS } from "./stage-theme";
import { StageStepArrow } from "./stage-bits";

export function BookingStageStrip({
  resourceStageStripRef,
  bookingStages,
  stageCountsLocal,
  resourceStageFilter,
  activeResourceStageRef,
  setResourceStageFilter,
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-3 shadow-none">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 px-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Booking pipeline
        </span>
        <span className="text-[11px] text-muted-foreground/60">
          Click a stage to filter
        </span>
      </div>
      <div
        ref={resourceStageStripRef}
        className="flex w-full gap-1 overflow-x-auto pb-1 pr-8 sm:gap-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {bookingStages
          .filter(
            (stage) =>
              !stage.orphan ||
              (stageCountsLocal[stage.key] || 0) > 0,
          )
          .map((stage, index) => {
            const theme =
              STAGE_THEMES[stage.key] || DEFAULT_STAGE_THEME;
            const isActive =
              resourceStageFilter === stage.key;
            const count = stageCountsLocal[stage.key] || 0;
            const isOrphan = Boolean(stage.orphan);
            const isCancelled = Boolean(stage.cancelled);
            const kicker = isOrphan
              ? "Other"
              : isCancelled
                ? "Inactive"
                : stage.terminal
                  ? "Final"
                  : `Step ${index + 1}`;
            const hint =
              STAGE_HINTS[stage.key] || "Workflow step";
            const widthClass = isActive
              ? "flex-1 min-w-max shrink-0"
              : "flex-1 min-w-[54px]";

            return (
              <button
                key={stage.key}
                ref={isActive ? activeResourceStageRef : null}
                type="button"
                onClick={() =>
                  setResourceStageFilter(
                    isActive ? null : stage.key,
                  )
                }
                aria-pressed={isActive}
                className={`relative flex flex-col items-center justify-center rounded-xl p-1.5 text-center transition duration-200 group hover:-translate-y-0.5 hover:shadow-none focus:outline-none sm:p-2.5 md:p-3 ${widthClass} ${
                  isActive
                    ? `${theme.activeBg} border-2 ${theme.activeBorder} shadow-none`
                    : `bg-card border border-border ${theme.hover} shadow-none`
                }`}
              >
                <div className="flex w-full items-center justify-center gap-2 sm:justify-between">
                  <span
                    className={`hidden items-center text-[10px] font-semibold uppercase tracking-wider sm:flex ${isActive ? theme.text : "text-muted-foreground/60"}`}
                  >
                    {kicker}
                  </span>
                  <span
                    className={`rounded-full border px-1 py-0 text-[9px] font-bold tabular-nums sm:px-2 sm:py-0.5 sm:text-[11px] ${isActive ? theme.badgeActive : theme.badge}`}
                  >
                    {count}
                  </span>
                </div>
                <span
                  className={`mt-1 block text-[10px] font-semibold leading-tight text-foreground sm:mt-1.5 sm:text-sm ${isActive ? "whitespace-nowrap" : "w-full truncate"}`}
                  title={stage.label}
                >
                  {stage.label}
                </span>
                <span
                  className={`mt-0.5 hidden text-[10px] font-medium sm:block sm:text-[11px] ${isActive ? theme.text : "text-muted-foreground"}`}
                >
                  {hint}
                </span>
                {!isOrphan &&
                  !isCancelled &&
                  stage.key !== "completed" && (
                    <StageStepArrow theme={theme} />
                  )}
              </button>
            );
          })}
      </div>
    </section>
  );
}
