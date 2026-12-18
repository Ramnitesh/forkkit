"use client";

import { Fragment, useState } from "react";

import AppPagination from "@/components/ui/app-pagination";
import { useClientPagination } from "@/components/common/use-client-pagination";

/*
 * The rows of an import review, a page at a time so a file of thousands stays fast.
 * Each row has `key` and `errors`; renderRow draws one. Offers to show only rows to fix.
 */
export function ImportReviewList({ rows, renderRow, itemLabel = "rows" }) {
  const [onlyInvalid, setOnlyInvalid] = useState(false);
  const invalid = rows.filter((row) => row.errors.length).length;
  const shown = onlyInvalid && invalid ? rows.filter((row) => row.errors.length) : rows;
  const { pageRows, pagination } = useClientPagination(shown, String(onlyInvalid), 25);

  return (
    <div className="space-y-3">
      {invalid > 0 && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={onlyInvalid} onChange={(event) => setOnlyInvalid(event.target.checked)} />
          Show only the {invalid} {invalid === 1 ? "row" : "rows"} that need fixing
        </label>
      )}

      <ul className="space-y-3">
        {pageRows.map((row) => (
          <Fragment key={row.key}>{renderRow(row)}</Fragment>
        ))}
      </ul>

      {pagination.totalItems > pagination.pageSize && (
        <AppPagination {...pagination} itemLabel={itemLabel} pageSizeOptions={[10, 25, 50]} />
      )}
    </div>
  );
}
