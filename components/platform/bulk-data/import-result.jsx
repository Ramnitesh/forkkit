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
      <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
        Import Completed
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="text-xs uppercase tracking-wide text-emerald-700">
            Categories Created
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-800">
            {importResult.categoriesCreated || 0}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="text-xs uppercase tracking-wide text-amber-700">
            Categories Existing
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-800">
            {importResult.categoriesExisting || 0}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="text-xs uppercase tracking-wide text-emerald-700">
            Products Created
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-800">
            {importResult.productsCreated || 0}
          </div>
        </div>

        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="text-xs uppercase tracking-wide text-red-700">
            Products Skipped
          </div>
          <div className="mt-2 text-2xl font-bold text-red-800">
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
