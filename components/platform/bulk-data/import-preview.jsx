"use client";

/* What the file contains, row by row, before anything is imported. */

import { CheckCircle2, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function ImportPreview({
  parsedPreview,
  selectedTenant,
  selectedTenantId,
  fileName,
  categorySummary,
  productSummary,
  validProductsForImport,
  hasBlockingErrors,
  importing,
  handleImport,
}) {
  return (
    <>
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
          <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
          Import Preview
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm text-slate-500">Business</div>
            <div className="mt-1 text-xl font-semibold text-slate-900">
              {selectedTenant?.name || "Selected business"}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm text-slate-500">File</div>
            <div className="mt-1 text-xl font-semibold text-slate-900">
              {fileName}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 p-4">
            <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
              Categories
            </div>

            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-lg bg-emerald-50 p-3 text-center">
                <div className="text-slate-500">New</div>
                <div className="text-xl font-bold text-emerald-600">
                  {categorySummary.new}
                </div>
              </div>
              <div className="rounded-lg bg-amber-50 p-3 text-center">
                <div className="text-slate-500">Existing</div>
                <div className="text-xl font-bold text-amber-600">
                  {categorySummary.existing}
                </div>
              </div>
              <div className="rounded-lg bg-red-50 p-3 text-center">
                <div className="text-slate-500">Error</div>
                <div className="text-xl font-bold text-red-600">
                  {categorySummary.errors}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 p-4">
            <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
              Products
            </div>

            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-lg bg-emerald-50 p-3 text-center">
                <div className="text-slate-500">New</div>
                <div className="text-xl font-bold text-emerald-600">
                  {productSummary.new}
                </div>
              </div>
              <div className="rounded-lg bg-amber-50 p-3 text-center">
                <div className="text-slate-500">Existing</div>
                <div className="text-xl font-bold text-amber-600">
                  {productSummary.existing}
                </div>
              </div>
              <div className="rounded-lg bg-red-50 p-3 text-center">
                <div className="text-slate-500">Error</div>
                <div className="text-xl font-bold text-red-600">
                  {productSummary.errors}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 text-lg font-semibold text-slate-900">
          Categories
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Name
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Icon
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Order
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Status
                </th>
              </tr>
            </thead>

            <tbody>
              {parsedPreview.categories.length === 0 ? (
                <tr>
                  <td className="px-3 py-6 text-slate-500" colSpan={4}>
                    No category rows found.
                  </td>
                </tr>
              ) : (
                parsedPreview.categories.map((entry) => (
                  <tr
                    key={`category-${entry.row}-${entry.name || "empty"}`}
                    className="border-b border-slate-100"
                  >
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.name || "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.icon || "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.order ?? "-"}
                    </td>
                    <td className="px-3 py-2 align-top">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${entry.status === "Ready" ? "bg-emerald-100 text-emerald-700" : entry.status === "Existing" ? "bg-amber-100 text-amber-700" : entry.status === "Duplicate" ? "bg-violet-100 text-violet-700" : "bg-red-100 text-red-700"}`}
                      >
                        {entry.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 text-lg font-semibold text-slate-900">
          Products
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Category
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Product
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Price
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Discount
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Diet
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Available
                </th>
                <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                  Status
                </th>
              </tr>
            </thead>

            <tbody>
              {parsedPreview.products.length === 0 ? (
                <tr>
                  <td className="px-3 py-6 text-slate-500" colSpan={7}>
                    No product rows found.
                  </td>
                </tr>
              ) : (
                parsedPreview.products.map((entry) => (
                  <tr
                    key={`product-${entry.row}-${entry.name || "empty"}`}
                    className="border-b border-slate-100"
                  >
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.category || "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.name || "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.price ?? "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.discountPrice ?? "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.diet || "-"}
                    </td>
                    <td className="px-3 py-2 align-top text-slate-800">
                      {entry.available === null
                        ? "-"
                        : String(entry.available)}
                    </td>
                    <td className="px-3 py-2 align-top">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${entry.status === "Ready" ? "bg-emerald-100 text-emerald-700" : entry.status === "Existing" ? "bg-amber-100 text-amber-700" : entry.status === "Duplicate" ? "bg-violet-100 text-violet-700" : "bg-red-100 text-red-700"}`}
                      >
                        {entry.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {parsedPreview.products.some(
          (entry) => entry.errors.length > 0,
        ) && (
          <div className="mt-5 space-y-3">
            {parsedPreview.products
              .filter((entry) => entry.errors.length > 0)
              .slice(0, 8)
              .map((entry) => (
                <div
                  key={`error-${entry.row}`}
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  <div className="font-semibold">
                    Products Row {entry.row}
                  </div>
                  <div className="mt-1">
                    <span className="font-medium">Category:</span>{" "}
                    {entry.category || "-"}
                  </div>
                  <div className="mt-1">
                    <span className="font-medium">Error:</span>{" "}
                    {entry.errors.join(", ")}
                  </div>
                </div>
              ))}
          </div>
        )}
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-slate-600">
          {hasBlockingErrors
            ? "Fix the invalid rows before importing. Nothing is imported until then."
            : `${validProductsForImport.length} valid products will be imported.`}
        </div>

        <Button
          onClick={handleImport}
          disabled={importing || hasBlockingErrors || !selectedTenantId}
          className="min-w-[180px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          {importing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Importing...
            </>
          ) : (
            <>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              Import Data
            </>
          )}
        </Button>
      </div>
    </>
  );
}
