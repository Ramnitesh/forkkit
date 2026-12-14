"use client";

import { Store } from "lucide-react";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { templateLabel } from "@/components/platform/analytics/constants";

export default function TopStores({ topStores }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900 mb-1">Top stores</h3>

      <p className="mb-4 text-xs text-slate-400">
        Where the storefront traffic is going
      </p>

      {topStores.length === 0 ? (
        <p className="text-sm text-slate-400">
          No storefront views yet.
        </p>
      ) : (
        <div className="space-y-2">
          {topStores.map((store, index) => (
            <div
              key={store.slug}
              className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
            >
              <span className="w-5 text-xs font-semibold text-slate-400">
                {index + 1}
              </span>

              <Store className="h-4 w-4 shrink-0 text-slate-400" />

              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-800 truncate">
                  {store.name}
                </div>

                <div className="text-[11px] text-slate-400">
                  <StoreSlugLink slug={store.slug} /> ·{" "}
                  {templateLabel(store.template)}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-sm font-semibold text-slate-800">
                  {store.views.toLocaleString("en-IN")}
                </div>

                <div className="text-[11px] text-slate-400">
                  {store.visitors} unique
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
