"use client";

import { ChevronDown } from "lucide-react";
import { WEEK_DAYS, isAllDayHours } from "@/lib/business/business-hours";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SettingsTimeInput } from "./settings-fields";

export function StoreWeeklyHours({
  weeklyHoursOpen,
  setWeeklyHoursOpen,
  normalizedHours,
  activeDay,
  isBusy,
  setActiveDay,
  updateDayHours,
  applyHoursToAllDays,
  setDayAllDay,
}) {
  return (
    <div className="md:col-span-2 mt-2 border-t border-border pt-4">
      <button
        type="button"
        aria-expanded={weeklyHoursOpen}
        aria-controls="weekly-hours-settings"
        className="flex w-full items-center justify-between gap-3 text-left"
        onClick={() => setWeeklyHoursOpen((open) => !open)}
      >
        <span>
          <span className="block text-sm font-semibold">
            Weekly hours
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Pick a day to edit its shifts and breaks, or set it open
            24 hours.
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            weeklyHoursOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {weeklyHoursOpen && (
        <div id="weekly-hours-settings" className="mt-3 pt-3">
          {/* DAY TABS */}
          <div className="mt-3 grid grid-cols-7 gap-1 rounded-xl bg-muted p-1">
            {WEEK_DAYS.map(({ key, short }) => {
              const day = normalizedHours[key] || {};

              const isActive = activeDay === key;

              return (
                <button
                  key={key}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setActiveDay(key)}
                  title={
                    day.closed
                      ? "Closed"
                      : `${day.open || "?"} - ${day.close || "?"}`
                  }
                  className={`flex flex-col items-center rounded-lg px-1 py-2 text-xs font-medium transition-all ${isActive ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <span>{short}</span>
                </button>
              );
            })}
          </div>

          {/* SELECTED DAY EDITOR */}
          {(() => {
            const day = normalizedHours[activeDay] || {};

            const updateDay = (patch) =>
              updateDayHours(activeDay, patch);
            const is24Hours = isAllDayHours(day);

            return (
              <div className="mt-3 space-y-3 rounded-xl border bg-muted p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Label className="text-sm font-semibold">
                    {
                      WEEK_DAYS.find((d) => d.key === activeDay)
                        ?.label
                    }
                  </Label>

                  <div className="flex flex-wrap items-center gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={applyHoursToAllDays}
                    >
                      Apply to all days
                    </Button>

                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Switch
                        checked={is24Hours}
                        disabled={isBusy}
                        onCheckedChange={(value) =>
                          setDayAllDay(activeDay, value)
                        }
                      />
                      24 hours
                    </label>

                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={!day.closed}
                        disabled={isBusy}
                        onChange={(event) =>
                          updateDay({ closed: !event.target.checked })
                        }
                      />
                      Open
                    </label>
                  </div>
                </div>

                {is24Hours ? (
                  <p className="text-xs text-muted-foreground">
                    Open from 12:00 AM to 11:59 PM. Turn off 24 hours
                    to edit the shift, break or second shift.
                  </p>
                ) : day.closed ? (
                  <p className="text-xs text-muted-foreground">
                    This day is marked closed.
                  </p>
                ) : (
                  <>
                    {/* SHIFT 1 */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <Label className="text-xs">Opens at</Label>

                        <SettingsTimeInput
                          step="60"
                          value={day.open || ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            updateDay({ open: e.target.value })
                          }
                          className="mt-1"
                        />
                      </div>

                      <div className="min-w-0">
                        <Label className="text-xs">Closes at</Label>

                        <SettingsTimeInput
                          step="60"
                          value={day.close || ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            updateDay({ close: e.target.value })
                          }
                          className="mt-1"
                        />
                      </div>
                    </div>

                    {/* BREAK */}
                    <div className="rounded-lg border bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium">
                          Break hours
                        </Label>

                        {day.break?.start && day.break?.end && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateDay({ break: null })}
                            className="text-xs font-medium text-danger hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <SettingsTimeInput
                          step="60"
                          value={day.break?.start || ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            updateDay({
                              break: {
                                ...(day.break || {}),
                                start: e.target.value,
                              },
                            })
                          }
                        />

                        <SettingsTimeInput
                          step="60"
                          value={day.break?.end || ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            updateDay({
                              break: {
                                ...(day.break || {}),
                                end: e.target.value,
                              },
                            })
                          }
                        />
                      </div>

                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        Breaks can be during either shift or in the
                        gap between them, within the
                        opening-to-final-close range. Example: 9:00
                        AM-1:00 PM, break 2:30-4:00 PM, second shift
                        5:30-8:30 PM. A break in the gap does not
                        change booking availability.
                      </p>
                    </div>

                    {/* SECOND SHIFT */}
                    <div className="rounded-lg border bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-medium">
                          Second shift
                        </Label>

                        {day.shift2 ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              updateDay({ shift2: null })
                            }
                            className="text-xs font-medium text-danger hover:underline"
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              updateDay({
                                shift2: { open: "", close: "" },
                              })
                            }
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            + Add shift
                          </button>
                        )}
                      </div>

                      {day.shift2 && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <SettingsTimeInput
                            step="60"
                            value={day.shift2.open || ""}
                            disabled={isBusy}
                            onChange={(e) =>
                              updateDay({
                                shift2: {
                                  ...(day.shift2 || {}),
                                  open: e.target.value,
                                },
                              })
                            }
                          />

                          <SettingsTimeInput
                            step="60"
                            value={day.shift2.close || ""}
                            disabled={isBusy}
                            onChange={(e) =>
                              updateDay({
                                shift2: {
                                  ...(day.shift2 || {}),
                                  close: e.target.value,
                                },
                              })
                            }
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
