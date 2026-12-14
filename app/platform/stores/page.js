"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import ErrorAlert from "@/components/common/error-alert";
import PageHeader from "@/components/common/page-header";
import SearchInput from "@/components/common/search-input";
import SelectField from "@/components/common/select-field";
import { useClientPagination } from "@/components/common/use-client-pagination";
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

  const { pageRows, pagination } = useClientPagination(sortedTenants, `${search.trim()}|${sort}`);

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Stores"
        description="Manage all businesses using Indocia"
        onRefresh={() => loadTenants(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search stores, email, phone, location, business type..."
          label="Search stores"
          className="w-full max-w-xl"
        />

        <SelectField
          inline
          label="Sort by"
          value={sort}
          onChange={setSort}
          options={[["recent", "Recently created"], ["name", "Name (A-Z)"]]}
        />
      </div>

      <TenantsTable
        tenants={pageRows}
        onView={setSelectedTenant}
        loading={loading}
        pagination={pagination}
        searching={Boolean(search.trim())}
      />

      {selectedTenant && (
        <TenantModal
          tenantId={selectedTenant.id}
          onClose={() => setSelectedTenant(null)}
        />
      )}
    </main>
  );
}
