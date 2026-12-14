"use client";

import { ArrowLeft } from "lucide-react";
import TenantActivityFeed from "@/components/platform/ui/TenantActivityFeed";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { templateLabel } from "@/components/platform/analytics/constants";

export default function TenantDetail({
  setSelectedTenant,
  selectedTenant,
  dateFrom,
  dateTo,
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => setSelectedTenant(null)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to stores
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-900">
              {selectedTenant.name || "Unnamed store"}
            </h3>

            <p className="text-sm text-slate-500">
              <StoreSlugLink slug={selectedTenant.slug} />
            </p>

            <p className="mt-1 text-xs text-slate-400">
              What {selectedTenant.name || "this tenant"} is doing in
              their dashboard - which features they explore and when
              they sign in.
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {templateLabel(selectedTenant.template)}
          </span>
        </div>

        <TenantActivityFeed
          tenantId={selectedTenant.id}
          from={dateFrom}
          to={dateTo}
        />
      </div>
    </>
  );
}
