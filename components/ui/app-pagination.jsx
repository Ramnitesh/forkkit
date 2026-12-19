"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const DEFAULT_SIZES = [10, 25, 50, 100];

export default function AppPagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_SIZES,
  itemLabel = "items",
  className,
  alwaysShow = false,
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const canPrev = safePage > 1;
  const canNext = safePage < safeTotalPages;
  const showPager = safeTotalPages > 1;
  const showSize = typeof onPageSizeChange === "function";
  /* A list can start on a size that is not in the menu (e.g. 5); keep it listed so the box is never blank. */
  const sizes = pageSizeOptions.includes(Number(pageSize))
    ? pageSizeOptions
    : [...pageSizeOptions, Number(pageSize)].sort((a, b) => a - b);

  if (!alwaysShow && !showPager && !showSize) return null;

  const from =
    totalItems > 0 && pageSize ? (safePage - 1) * Number(pageSize) + 1 : 0;
  const to =
    totalItems > 0 && pageSize
      ? Math.min(safePage * Number(pageSize), totalItems)
      : 0;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="text-xs font-medium text-muted-foreground">
        {totalItems > 0 ? (
          <>
            Showing{" "}
            <span className="font-semibold text-foreground">{from}</span> to{" "}
            <span className="font-semibold text-foreground">{to}</span> of{" "}
            <span className="font-semibold text-foreground">{totalItems}</span>{" "}
            {itemLabel}
          </>
        ) : (
          <>
            Showing page{" "}
            <span className="font-semibold text-foreground">{safePage}</span> of{" "}
            <span className="font-semibold text-foreground">{safeTotalPages}</span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {showSize && (
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(Number(v))}
          >
            <SelectTrigger className="h-9 w-[104px] rounded-lg bg-card text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sizes.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} / page
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 px-3"
          disabled={!canPrev}
          onClick={() => onPageChange(safePage - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          Prev
        </Button>

        <div className="flex h-9 min-w-9 items-center justify-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground">
          {safePage}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 px-3"
          disabled={!canNext}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
