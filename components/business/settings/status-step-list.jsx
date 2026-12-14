"use client";

import { Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DragHandle } from "@/components/common/drag-handle";
import { useDragSort } from "@/hooks/use-drag-sort";

/* The steps of one workflow, in the order the team follows them. */
export function StatusStepList({
  kind,
  rows,
  isBusy,
  setSteps,
  statusLabelValue,
  updateStatusLabelDraft,
  renameStep,
  clearStatusLabelDraft,
  toggleStep,
  removeStep,
}) {
  const { draggingId, itemProps, handleProps } = useDragSort({
    group: `status-${kind}`,
    items: rows,
    getId: (row) => row.key,
    onChange: (next) => setSteps(kind, next),
    disabled: isBusy,
  });

  return (
    <div className="mt-3 space-y-1.5">
      {rows.map((row, index) => (
        <div
          key={row.key}
          {...itemProps(row.key)}
          className={`flex items-center gap-2 rounded-lg py-0.5 ${
            draggingId === row.key ? "bg-primary/10 ring-2 ring-primary/30" : ""
          }`}
        >
          <DragHandle label={`Reorder ${row.label}`} {...handleProps(row.key)} />

          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <Input
              className="h-9 w-full min-w-0 text-sm sm:flex-1"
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

            <span className="truncate text-[11px] text-muted-foreground">
              #{row.key}
            </span>
          </div>

          <Switch
            checked={row.enabled !== false}
            disabled={isBusy}
            onCheckedChange={(value) => toggleStep(kind, index, value)}
          />

          {row.custom ? (
            <button
              type="button"
              aria-label="Remove status"
              title="Remove status"
              disabled={isBusy}
              onClick={() => removeStep(kind, index)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-danger hover:bg-danger-surface disabled:opacity-30"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
