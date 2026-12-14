"use client";

/* What the file contains, row by row, before anything is imported. */

import { CheckCircle2, FileSpreadsheet, Loader2 } from "lucide-react";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const STATUS_TONES = { Ready: "success", Existing: "warning", Duplicate: "info" };

const text = (key, header) => ({ key, header, cell: (entry) => entry[key] || "-" });
const amount = (key, header) => ({ key, header, cell: (entry) => entry[key] ?? "-" });
const STATUS = {
  key: "status",
  header: "Status",
  cell: (entry) => <StatusBadge tone={STATUS_TONES[entry.status] || "danger"}>{entry.status}</StatusBadge>,
};

const CATEGORY_COLUMNS = [text("name", "Name"), text("icon", "Icon"), amount("order", "Order"), STATUS];
const PRODUCT_COLUMNS = [
  text("category", "Category"),
  text("name", "Product"),
  amount("price", "Price"),
  amount("discountPrice", "Discount"),
  text("diet", "Diet"),
  { key: "available", header: "Available", cell: (entry) => (entry.available === null ? "-" : String(entry.available)) },
  STATUS,
];

/* Two rows of a sheet can share a name, so the row number is part of the key. */
const withIds = (rows) => rows.map((entry) => ({ ...entry, id: `${entry.row}-${entry.name || "empty"}` }));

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
  const categories = useClientPagination(withIds(parsedPreview.categories), fileName);
  const products = useClientPagination(withIds(parsedPreview.products), fileName);

  return (
    <>
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
          <FileSpreadsheet className="h-5 w-5 text-primary" />
          Import Preview
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-muted p-4">
            <div className="text-sm text-muted-foreground">Business</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {selectedTenant?.name || "Selected business"}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-muted p-4">
            <div className="text-sm text-muted-foreground">File</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {fileName}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border p-4">
            <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Categories
            </div>

            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-lg bg-success-surface p-3 text-center">
                <div className="text-muted-foreground">New</div>
                <div className="text-xl font-bold text-success">
                  {categorySummary.new}
                </div>
              </div>
              <div className="rounded-lg bg-warning-surface p-3 text-center">
                <div className="text-muted-foreground">Existing</div>
                <div className="text-xl font-bold text-warning">
                  {categorySummary.existing}
                </div>
              </div>
              <div className="rounded-lg bg-danger-surface p-3 text-center">
                <div className="text-muted-foreground">Error</div>
                <div className="text-xl font-bold text-danger">
                  {categorySummary.errors}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border p-4">
            <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Products
            </div>

            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-lg bg-success-surface p-3 text-center">
                <div className="text-muted-foreground">New</div>
                <div className="text-xl font-bold text-success">
                  {productSummary.new}
                </div>
              </div>
              <div className="rounded-lg bg-warning-surface p-3 text-center">
                <div className="text-muted-foreground">Existing</div>
                <div className="text-xl font-bold text-warning">
                  {productSummary.existing}
                </div>
              </div>
              <div className="rounded-lg bg-danger-surface p-3 text-center">
                <div className="text-muted-foreground">Error</div>
                <div className="text-xl font-bold text-danger">
                  {productSummary.errors}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 text-lg font-semibold text-foreground">
          Categories
        </div>

        <DataList
          bare
          columns={CATEGORY_COLUMNS}
          rows={categories.pageRows}
          pagination={categories.pagination}
          itemLabel="categories"
          empty={{ title: "No category rows found." }}
        />
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 text-lg font-semibold text-foreground">
          Products
        </div>

        <DataList
          bare
          columns={PRODUCT_COLUMNS}
          rows={products.pageRows}
          pagination={products.pagination}
          itemLabel="products"
          empty={{ title: "No product rows found." }}
        />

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
                  className="rounded-xl border border-danger/20 bg-danger-surface p-3 text-sm text-danger"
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
        <div className="text-sm text-muted-foreground">
          {hasBlockingErrors
            ? "Fix the invalid rows before importing. Nothing is imported until then."
            : `${validProductsForImport.length} valid products will be imported.`}
        </div>

        <Button
          onClick={handleImport}
          disabled={importing || hasBlockingErrors || !selectedTenantId}
          className="min-w-[180px]"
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
