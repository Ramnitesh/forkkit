"use client";

import { Eye } from "lucide-react";

export default function TopPages({ topPages }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900 mb-1">Top pages</h3>

      <p className="mb-4 text-xs text-slate-400">
        Which pages visitors are opening
      </p>

      {topPages.length === 0 ? (
        <p className="text-sm text-slate-400">
          No page views yet.
        </p>
      ) : (
        <div className="space-y-2">
          {topPages.slice(0, 8).map((page) => (
            <div
              key={`${page.path}-${page.views}`}
              className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
            >
              <Eye className="h-4 w-4 shrink-0 text-slate-400" />

              <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-600">
                {page.path}
              </span>

              <span className="shrink-0 text-sm font-semibold text-slate-800">
                {page.views.toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
