"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";

/*
 * Prev / next control for the account lists, driven by the `pagination`
 * object `useClientPagination` returns. Renders nothing for a single page so
 * short lists stay uncluttered.
 */
export function AccountPager({ pagination, itemLabel = "items", className = "" }) {
  const { primary } = useTenantTheme();

  const { page, pageSize, totalItems, totalPages, onPageChange } = pagination;

  if (totalPages <= 1) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  const buttonClass =
    "flex h-9 items-center gap-1 rounded-lg border px-3 text-xs font-semibold transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div
      className={`flex items-center justify-between gap-2 pt-3 ${className}`}
    >
      <button
        type="button"
        className={buttonClass}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" />
        Prev
      </button>

      <p className="text-center text-xs text-muted-foreground">
        <span className="font-semibold" style={{ color: primary }}>
          {from}-{to}
        </span>{" "}
        of {totalItems} {itemLabel}
      </p>

      <button
        type="button"
        className={buttonClass}
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
