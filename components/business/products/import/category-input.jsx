"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";

/* A text box that suggests existing categories while you type; any other text becomes a new category. */
export function CategoryInput({ value, onChange, categories, placeholder, className = "h-9" }) {
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  const matches = categories.filter((item) => item.name.toLowerCase().includes(query));
  const exact = categories.some((item) => item.name.toLowerCase() === query);

  return (
    <div className="relative min-w-0 flex-1">
      <Input
        className={className}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
      />
      {open && matches.length > 0 && !(exact && matches.length === 1) && (
        <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border border-border bg-popover p-1 shadow-md">
          {matches.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="w-full rounded px-2 py-1.5 text-left text-sm text-foreground hover:bg-muted"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(item.name);
                  setOpen(false);
                }}
              >
                {item.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.trim() && !exact && <p className="mt-1 text-[11px] text-muted-foreground">New category</p>}
    </div>
  );
}
