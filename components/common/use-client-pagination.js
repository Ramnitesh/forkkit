"use client";

import { useState } from "react";

/*
 * Pages a list that is already loaded in the browser. Changing `resetKey`
 * (the search text, a filter) goes back to the first page.
 */
export function useClientPagination(rows, resetKey = "", initialSize = 10) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const [pageSize, setPageSize] = useState(initialSize);

  const totalItems = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const page = Math.min(state.key === resetKey ? state.page : 1, totalPages);

  return {
    pageRows: rows.slice((page - 1) * pageSize, page * pageSize),
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      onPageChange: (next) => setState({ key: resetKey, page: Math.max(1, Math.min(next, totalPages)) }),
      onPageSizeChange: (size) => {
        setPageSize(size);
        setState({ key: resetKey, page: 1 });
      },
    },
  };
}
