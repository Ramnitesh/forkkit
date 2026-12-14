"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import TenantsTable from "@/components/platform/ui/TenantsTable";
import TenantModal from "@/components/platform/ui/TenantModal";
import { platformApi } from "@/components/platform/ui/platformApi";
import { getTemplateLabel } from "@/lib/storefront/templates";
import { getBusinessTypeLabel, getIndustryLabel } from "@/lib/business/industry-setup";

function businessTypeLabel(tenant) {
  return getBusinessTypeLabel(
    tenant?.industry,
    tenant?.industrySetup,
    getTemplateLabel(tenant?.template),
  );
}

export default function PlatformTenantsPage() {
  const [tenants, setTenants] = useState([]);
  const [selectedTenant, setSelectedTenant] = useState(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadTenants = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");
      const data = await platformApi("tenants");
      setTenants(data.tenants || []);
    } catch (err) {
      console.error("Stores load error:", err);
      setError(err?.message || "Unable to load stores.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  const filteredTenants = useMemo(() => {
    const query = search.toLowerCase().trim();
    if (!query) return tenants;

    return tenants.filter((tenant) =>
      [
        tenant.name,
        tenant.slug,
        "-",
        tenant.whatsappNumber,
        tenant.phone,
        tenant.address,
        tenant.status,
        getTemplateLabel(tenant.template),
        getIndustryLabel(tenant.industry, null),
        businessTypeLabel(tenant),
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [tenants, search]);

  const sortedTenants = useMemo(() => {
    const nameOrder = (a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""));

    if (sort === "name") return [...filteredTenants].sort(nameOrder);

    return [...filteredTenants].sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;

      return bTime - aTime || nameOrder(a, b);
    });
  }, [filteredTenants, sort]);

  if (loading) return <LoadingState />;

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Stores"
        description="Manage all businesses using Indocia"
        onRefresh={() => loadTenants(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PlatformSearch
          value={search}
          onChange={setSearch}
          placeholder="Search stores, email, phone, location, business type..."
          className="relative max-w-xl"
        />

        <label className="flex items-center gap-2 text-sm text-slate-600">
          Sort by
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="recent">Recently created</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </label>
      </div>

      <TenantsTable tenants={sortedTenants} onView={setSelectedTenant} />

      {selectedTenant && (
        <TenantModal
          tenantId={selectedTenant.id}
          onClose={() => setSelectedTenant(null)}
        />
      )}
    </main>
  );
}
