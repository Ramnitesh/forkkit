"use client";

/* The counts after an import. */

import { CheckCircle2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function ImportResult({
  importResult,
  resetImport,
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-foreground">
        <CheckCircle2 className="h-5 w-5 text-success" />
        Import Completed
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-success/20 bg-success-surface p-4">
          <div className="text-xs uppercase tracking-wide text-success">
            Categories Created
          </div>
          <div className="mt-2 text-2xl font-bold text-success">
            {importResult.categoriesCreated || 0}
          </div>
        </div>

        <div className="rounded-xl border border-warning/20 bg-warning-surface p-4">
          <div className="text-xs uppercase tracking-wide text-warning">
            Categories Existing
          </div>
          <div className="mt-2 text-2xl font-bold text-warning">
            {importResult.categoriesExisting || 0}
          </div>
        </div>

        <div className="rounded-xl border border-success/20 bg-success-surface p-4">
          <div className="text-xs uppercase tracking-wide text-success">
            Products Created
          </div>
          <div className="mt-2 text-2xl font-bold text-success">
            {importResult.productsCreated || 0}
          </div>
        </div>

        <div className="rounded-xl border border-danger/20 bg-danger-surface p-4">
          <div className="text-xs uppercase tracking-wide text-danger">
            Products Skipped
          </div>
          <div className="mt-2 text-2xl font-bold text-danger">
            {importResult.productsSkipped || 0}
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-start">
        <Button variant="outline" onClick={resetImport}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Import Another File
        </Button>
      </div>
    </Card>
  );
}
