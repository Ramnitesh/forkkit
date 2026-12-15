"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ListFilter, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/*
 * A button that opens a searchable checklist, like the Categories filter on the products page.
 * options: [{ id, name, icon?, count? }]; selected: ids. An empty selection means "all".
 */
export default function MultiSelectDropdown({ label = "Categories", allLabel = "All categories", options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [open]);

  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
  const visible = options.filter((option) => option.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
      >
        <ListFilter className="h-3.5 w-3.5" />
        {label}
        {selected.length > 0 && <span className="rounded bg-primary/10 px-1 text-[10px] text-primary">{selected.length}</span>}
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-64 rounded-xl border border-border bg-card p-1 shadow-lg sm:left-auto sm:right-0">
          <div className="relative p-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${label.toLowerCase()}`}
              className="h-8 pl-7 text-[11px]"
            />
          </div>

          <div className="max-h-52 overflow-y-auto px-0.5 pb-1">
            <button
              type="button"
              onClick={() => onChange([])}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-foreground hover:bg-muted"
            >
              <span>{allLabel}</span>
              {selected.length === 0 && <Check className="h-3 w-3 text-primary" />}
            </button>

            {visible.length ? (
              visible.map((option) => {
                const checked = selected.includes(option.id);

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggle(option.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] hover:bg-muted"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                          checked ? "border-primary bg-primary text-primary-foreground" : "border-border"
                        }`}
                      >
                        {checked && <Check className="h-2 w-2" />}
                      </span>
                      <span className="truncate">
                        {option.icon} {option.name}
                      </span>
                    </span>
                    {option.count !== undefined && <span className="text-[10px] text-muted-foreground">{option.count}</span>}
                  </button>
                );
              })
            ) : (
              <p className="px-2 py-3 text-center text-[10px] text-muted-foreground">Nothing found</p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
            <button type="button" onClick={() => onChange([])} className="text-[10px] font-semibold text-muted-foreground hover:text-foreground">
              Clear
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground">
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
