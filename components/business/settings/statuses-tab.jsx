"use client";

import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { StatusStepList } from "@/components/business/settings/status-step-list";

export function StatusesTab({
  canSaveBusiness,
  renderBusinessActions,
  workflows,
  isBusy,
  addStep,
  resetWorkflow,
  statusConfig,
  setSteps,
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
            drag to reorder them, or add a status of your own. Added statuses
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

          <StatusStepList
            kind={kind}
            rows={statusConfig[kind] || []}
            isBusy={isBusy}
            setSteps={setSteps}
            statusLabelValue={statusLabelValue}
            updateStatusLabelDraft={updateStatusLabelDraft}
            renameStep={renameStep}
            clearStatusLabelDraft={clearStatusLabelDraft}
            toggleStep={toggleStep}
            removeStep={removeStep}
          />
        </div>
      ))}

      <p className="mt-2 text-xs text-muted-foreground">
        Hidden steps no longer appear on new records, but older records
        saved with them stay intact and readable.
      </p>
    </div>
  );
}
