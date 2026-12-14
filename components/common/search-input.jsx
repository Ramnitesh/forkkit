"use client";

import { Loader2, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export default function SearchInput({ value, onChange, placeholder = "Search...", label = "Search", className, busy = false }) {
  return (
    <div className={cn("relative min-w-0 flex-1", className)}>
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
      <Input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-11 border-border bg-muted pl-9 pr-14 text-sm shadow-none placeholder:text-muted-foreground/60 focus-visible:bg-card"
      />
      {busy && (
        <Loader2 aria-hidden="true" className="absolute right-8 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}
    </div>
  );
}
