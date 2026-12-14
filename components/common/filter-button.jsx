"use client";

import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function FilterButton({
  open,
  onOpenChange,
  activeCount = 0,
  children,
  contentClassName = "",
  align = "end",
  ariaLabel = "Filters",
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={activeCount > 0 ? "primary" : "secondary"}
          aria-label={ariaLabel}
          className="relative h-11 w-11 shrink-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">Filters</span>
          {activeCount > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground sm:static sm:ml-0.5 sm:bg-primary-foreground/20 sm:text-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={8}
        className={`w-[min(92vw,22rem)] p-4 ${contentClassName}`}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
