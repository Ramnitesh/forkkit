"use client";

import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export function StatusesTab({
  canSaveBusiness,
  renderBusinessActions,
  workflows,
  isBusy,
  addStep,
  resetWorkflow,
  statusConfig,
  moveStep,
  statusLabelValue,
  updateStatusLabelDraft,
  renameStep,
  clearStatusLabelDraft,
  toggleStep,
  removeStep,
}) {
  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            Order & booking statuses
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            The workflow your team follows on each record type, set up for
            your business type. Rename a step, hide one you don't use,
            reorder them, or add a status of your own. Added statuses
            appear in the POS status picker, order steppers and payment
            status choice too. "Completed" and "Cancelled" are always the
            final steps.
          </p>
        </div>

        {canSaveBusiness && renderBusinessActions()}
      </div>

      {workflows.map(({ kind, title, note }) => (
        <div key={kind} className="mb-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label className="text-sm font-semibold">{title}</Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {note}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => addStep(kind)}
              >
                Add status
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => resetWorkflow(kind)}
              >
                Reset to default
              </Button>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {(statusConfig[kind] || []).map((row, index) => (
              <div
                key={row.key}
                className="flex flex-wrap items-center gap-2 rounded-xl border p-2"
              >
                {/* Up / down */}
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    aria-label="Move step up"
                    disabled={isBusy || index === 0}
                    onClick={() => moveStep(kind, index, -1)}
                    className="rounded px-1 text-xs text-muted-foreground disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    aria-label="Move step down"
                    disabled={
                      isBusy ||
                      index === (statusConfig[kind] || []).length - 1
                    }
                    onClick={() => moveStep(kind, index, 1)}
                    className="rounded px-1 text-xs text-muted-foreground disabled:opacity-30"
                  >
                    ▼
                  </button>
                </div>

                <div className="flex w-full min-w-0 flex-1 flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
                  <Input
                    className="h-8 w-full min-w-0 text-sm sm:flex-1"
                    maxLength={40}
                    disabled={isBusy}
                    value={statusLabelValue(kind, row)}
                    onChange={(e) => {
                      const value = e.target.value;

                      updateStatusLabelDraft(kind, row.key, value);
                      renameStep(kind, row.key, value);
                    }}
                    onBlur={() => clearStatusLabelDraft(kind, row.key)}
                  />

                  <span className="text-[11px] text-muted-foreground">
                    #{row.key}
                  </span>
                </div>

                <Switch
                  checked={row.enabled !== false}
                  disabled={isBusy}
                  onCheckedChange={(value) =>
                    toggleStep(kind, index, value)
                  }
                />

                {row.custom ? (
                  <button
                    type="button"
                    aria-label="Remove status"
                    disabled={isBusy}
                    onClick={() => removeStep(kind, index)}
                    className="rounded px-1 text-xs font-medium text-red-500 hover:bg-red-50 disabled:opacity-30"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ))}

      <p className="mt-2 text-xs text-muted-foreground">
        Hidden steps no longer appear on new records, but older records
        saved with them stay intact and readable.
      </p>
    </div>
  );
}
