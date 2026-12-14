"use client";

import { ArrowUpToLine, Search } from "lucide-react";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { templateLabel } from "@/components/platform/analytics/constants";
import { formatLastActivity } from "@/components/platform/analytics/format";
import RecentActivity from "@/components/platform/analytics/recent-activity";

export default function TenantList({
  recent,
  exportTenantActivity,
  exportingActivity,
  searchTerm,
  setSearchTerm,
  handleSearch,
  tenants,
  exportNotice,
  loading,
  setSelectedTenant,
}) {
  return (
    <>
      {recent.length > 0 && (
        <RecentActivity recent={recent} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={exportTenantActivity}
          disabled={exportingActivity}
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
        >
          <ArrowUpToLine className="h-3.5 w-3.5" />
          {exportingActivity ? "Exporting…" : "Export activity CSV"}
        </button>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleSearch();
            }}
            placeholder="Search stores by name or slug…"
            className="w-72 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-300"
          />
        </div>

        <button
          type="button"
          onClick={handleSearch}
          className="rounded-xl bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          Search
        </button>

        <span className="ml-auto text-xs text-slate-400">
          {tenants.length} {tenants.length === 1 ? "store" : "stores"}
        </span>
      </div>

      {exportNotice && (
        <p className="-mt-3 text-xs text-slate-500">{exportNotice}</p>
      )}

      {tenants.length === 0 && !loading ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
          No stores found. Once tenants sign in and explore their
          dashboard, their activity shows up here.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-400">
                <th className="px-4 py-3 font-medium">Store</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">
                  Sign-ins
                </th>
                <th className="px-4 py-3 font-medium text-right">
                  Activity
                </th>
                <th className="px-4 py-3 font-medium text-right">
                  Last active
                </th>
              </tr>
            </thead>

            <tbody>
              {tenants.map((tenant) => (
                <tr
                  key={tenant.id}
                  onClick={() => setSelectedTenant(tenant)}
                  className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">
                      {tenant.name || "Unnamed store"}
                    </div>

                    <div className="text-xs text-slate-400">
                      <StoreSlugLink slug={tenant.slug} />
                    </div>
                  </td>

                  <td className="px-4 py-3 text-xs text-slate-500">
                    {templateLabel(tenant.template)}
                  </td>

                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      {tenant.logins}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-right text-slate-700">
                    {tenant.events}
                  </td>

                  <td className="px-4 py-3 text-right text-xs text-slate-500">
                    {formatLastActivity(tenant.lastActivityAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
