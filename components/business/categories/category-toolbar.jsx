"use client";

import { ChevronDown, Check, ListFilter, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function CategoryToolbar({
  isService,
  cats,
  search,
  setSearch,
  selectedCategoryIds,
  setSelectedCategoryIds,
  toggleCategoryFilter,
  categoryCountLabel,
}) {
  return (
    <div className="mb-4 space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              isService ? "Search service categories" : "Search categories"
            }
            className="h-11 w-full pl-10"
          />
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-50"
            >
              <ListFilter className="h-3.5 w-3.5" />
              Categories
              {selectedCategoryIds.length > 0 ? (
                <span className="rounded bg-primary/10 px-1 text-[9px] text-primary">
                  {selectedCategoryIds.length}
                </span>
              ) : null}
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          </PopoverTrigger>

          <PopoverContent
            align="end"
            className="w-60 rounded-xl border border-border bg-card p-1 shadow-lg"
          >
            <p className="px-2 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
              Filter categories
            </p>
            <div className="max-h-44 overflow-y-auto">
              {cats.map((c) => {
                const checked = selectedCategoryIds.includes(c.id);

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCategoryFilter(c.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] hover:bg-muted"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border"
                        }`}
                      >
                        {checked ? <Check className="h-2 w-2" /> : null}
                      </span>
                      <span className="truncate">
                        {c.icon} {c.name}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategoryIds([])}
                className="text-[10px] font-semibold text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
              <span className="text-[10px] text-muted-foreground">
                {selectedCategoryIds.length} selected
              </span>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <p className="text-xs text-muted-foreground">
        Added {categoryCountLabel}{" "}
        {isService ? "service categories" : "categories"}
      </p>
    </div>
  );
}
