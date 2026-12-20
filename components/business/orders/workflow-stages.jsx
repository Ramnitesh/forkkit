"use client";

import { STAGE_THEMES, DEFAULT_STAGE_THEME, STAGE_HINTS } from "./stage-theme";
import { StageStepArrow } from "./stage-bits";

export function WorkflowStages({
  stageStripRef,
  stages,
  stageCounts,
  activeStage,
  activeStageRef,
  setActiveStage,
}) {
  return (
    <section>
      <div
        ref={stageStripRef}
        className="flex w-full gap-1 overflow-x-auto pb-1 pr-8 sm:gap-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {stages
          .filter(
            (stage) => !stage.orphan || (stageCounts[stage.key] || 0) > 0,
          )
          .map((stage, index) => {
            const theme = STAGE_THEMES[stage.key] || DEFAULT_STAGE_THEME;
            const isActive = activeStage === stage.key;
            const count = stageCounts[stage.key] || 0;
            const isOrphan = Boolean(stage.orphan);
            const isCancelled = Boolean(stage.cancelled);
            const kicker = isOrphan
              ? "Other"
              : isCancelled
                ? "Inactive"
                : stage.terminal
                  ? "Final"
                  : `Step ${index + 1}`;
            const hint = STAGE_HINTS[stage.key] || "Workflow step";
            const widthClass = isActive
              ? "flex-1 min-w-max shrink-0"
              : "flex-1 min-w-[54px] sm:min-w-[96px]";

            return (
              <button
                key={stage.key}
                ref={isActive ? activeStageRef : null}
                onClick={() => setActiveStage(stage.key)}
                aria-pressed={isActive}
                className={`relative flex flex-col items-center justify-center rounded-lg p-1.5 text-center transition focus:outline-none group sm:p-2.5 md:p-3 ${widthClass} ${
                  isActive
                    ? `${theme.activeBg} border-2 ${theme.activeBorder}`
                    : `bg-card border border-border ${theme.hover}`
                }`}
              >
                <div className="flex w-full min-w-0 items-center justify-center gap-2 sm:justify-between">
                  <span
                    className={`hidden min-w-0 items-center truncate text-[10px] font-semibold uppercase tracking-wider sm:flex sm:text-xs ${isActive ? theme.text : "text-muted-foreground"}`}
                  >
                    {kicker}
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-1 py-0 text-[9px] font-bold tabular-nums sm:px-2 sm:py-0.5 sm:text-[11px] ${isActive ? theme.badgeActive : theme.badge}`}
                  >
                    {count}
                  </span>
                </div>
                <span
                  className={`mt-1 block text-[10px] font-medium leading-tight text-foreground sm:text-sm ${isActive ? "whitespace-nowrap" : "w-full truncate"}`}
                  title={stage.label}
                >
                  {stage.label}
                </span>
                <span
                  className={`mt-0.5 hidden w-full truncate text-[10px] font-medium sm:block sm:text-[11px] ${isActive ? theme.text : "text-muted-foreground"}`}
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
