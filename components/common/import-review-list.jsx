"use client";

import { Fragment, useState } from "react";

import SearchInput from "@/components/common/search-input";
import AppPagination from "@/components/ui/app-pagination";
import { useClientPagination } from "@/components/common/use-client-pagination";

/*
 * The rows of an import review, a page at a time so a file of thousands stays fast.
 * Each row has `key` and `errors`; renderRow draws one. Offers to show only rows to fix.
 * With `searchText(row)` (all the text a row can be found by) a search box filters the rows.
 */
export function ImportReviewList({ rows, renderRow, itemLabel = "rows", searchText }) {
  const [onlyInvalid, setOnlyInvalid] = useState(false);
  const [query, setQuery] = useState("");
  const invalid = rows.filter((row) => row.errors.length).length;
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = searchText && terms.length ? rows.filter((row) => terms.every((term) => searchText(row).toLowerCase().includes(term))) : rows;
  const shown = onlyInvalid && invalid ? matching.filter((row) => row.errors.length) : matching;
  const { pageRows, pagination } = useClientPagination(shown, `${onlyInvalid}|${query}`, 25);

  return (
    <div className="space-y-3">
      {searchText && <SearchInput value={query} onChange={setQuery} placeholder={`Search ${itemLabel} by name, phone, amount, plan...`} label={`Search ${itemLabel}`} />}
      {invalid > 0 && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={onlyInvalid} onChange={(event) => setOnlyInvalid(event.target.checked)} />
          Show only the {invalid} {invalid === 1 ? "row" : "rows"} that need fixing
        </label>
      )}

      {searchText && terms.length > 0 && shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No {itemLabel} match “{query.trim()}”.</p>}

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
