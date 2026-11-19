"use client";

import { Search } from "lucide-react";

export default function PlatformSearch({
  value,
  onChange,
  placeholder = "Search...",
  className = "mb-6 relative max-w-xl",
}) {
  return (
    <div className={className}>
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />

      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full h-11 pl-11 pr-4 rounded-xl border border-slate-200 bg-white outline-none text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
      />
    </div>
  );
}
