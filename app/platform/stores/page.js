"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import TenantsTable from "@/components/platform/ui/TenantsTable";
import TenantModal from "@/components/platform/ui/TenantModal";
import { platformApi } from "@/components/platform/ui/platformApi";
import { getTemplateLabel } from "@/lib/templates";
import {
  getBusinessTypeLabel,
  getIndustryLabel,
} from "@/lib/industry-setup";

/* The business type of a store — the free-text "Other" type, the industry
 * label, or the storefront layout for stores created before the industry
 * column existed. */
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

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadTenants = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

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
    const q = search.toLowerCase().trim();

    if (!q) return tenants;

    return tenants.filter((tenant) => {
      return (
        tenant.name?.toLowerCase().includes(q) ||
        tenant.slug?.toLowerCase().includes(q) ||
        tenant.email?.toLowerCase().includes(q) ||
        tenant.whatsappNumber?.toString().toLowerCase().includes(q) ||
        tenant.phone?.toString().toLowerCase().includes(q) ||
        tenant.planName?.toLowerCase().includes(q) ||
        tenant.subscriptionStatus?.toLowerCase().includes(q) ||
        getTemplateLabel(tenant.template)?.toLowerCase().includes(q) ||
        getIndustryLabel(tenant.industry, null)?.toLowerCase().includes(q) ||
        businessTypeLabel(tenant)?.toLowerCase().includes(q)
      );
    });
  }, [tenants, search]);

  if (loading) {
    return <LoadingState />;
  }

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

      <PlatformSearch
        value={search}
        onChange={setSearch}
        placeholder="Search stores, email, phone, plan..."
      />

      <TenantsTable tenants={filteredTenants} onView={setSelectedTenant} />

      {selectedTenant && (
        <TenantModal
          tenantId={selectedTenant.id}
          onClose={() => setSelectedTenant(null)}
        />
      )}
    </main>
  );
}
