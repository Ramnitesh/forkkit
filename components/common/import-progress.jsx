"use client";

import { Progress } from "@/components/ui/progress";

/* Progress of a chunked import: a bar and how many rows are saved. */
export function ImportProgress({ done, total }) {
  const percent = total ? Math.round((done / total) * 100) : 0;

  return (
    <div role="status" className="w-full space-y-1">
      <Progress value={percent} aria-label="Import progress" />
      <p className="text-xs text-muted-foreground">
        Saving {done.toLocaleString()} of {total.toLocaleString()} ({percent}%). Keep this window open.
      </p>
    </div>
  );
}
