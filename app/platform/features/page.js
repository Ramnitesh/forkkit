"use client";

import ErrorAlert from "@/components/common/error-alert";
import { useCallback, useEffect, useState } from "react";

import PageHeader from "@/components/common/page-header";
import PageSkeleton from "@/components/common/page-skeleton";
import { FEATURES } from "@/lib/business/modules";
import FeatureCatalogTable from "@/components/platform/ui/FeatureCatalogTable";
import FeatureModal from "@/components/platform/ui/FeatureModal";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function PlatformFeaturesPage() {
  const [features, setFeatures] = useState(
    Object.keys(FEATURES).length ? Object.values(FEATURES) : []
  );

  const [selectedFeature, setSelectedFeature] = useState(null);

  const [featureModalOpen, setFeatureModalOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  /*
   * The catalog is stored in the `features` table and is editable from
   * this page (price, label, icon, status). lib/business/modules.js is only a
   * fallback so the page still renders if the platform API is down.
   * Re-fetching after every save is what makes edits visibly stick.
   */
  const loadFeatures = useCallback(async ({ silent = true } = {}) => {
    setError("");

    if (silent) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await platformApi("features");
      const catalog = Array.isArray(data?.features) ? data.features : [];

      setFeatures(catalog.length ? catalog : Object.values(FEATURES));
    } catch (err) {
      setError(err?.message || "Unable to load features.");
      setFeatures(Object.values(FEATURES));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeatures({ silent: false });
  }, [loadFeatures]);

  function openEditModal(feature) {
    setSelectedFeature(feature);
    setFeatureModalOpen(true);
  }

  function closeModal() {
    setFeatureModalOpen(false);
    setSelectedFeature(null);
  }

  if (loading) {
    return <PageSkeleton cards={3} />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Features & Pricing"
        description="Control what each feature costs, and turn features on or off for every business"
        onRefresh={() => loadFeatures()}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <div className="mt-6">
        <p className="text-sm text-muted-foreground">
          Edit feature pricing and details here, or use Availability as a
          platform-wide kill switch. Tenants still activate features separately
          through the entitlements system after payment or admin approval.
        </p>

        <p className="mt-2 text-xs text-muted-foreground">
          Total available features: {features.length}
        </p>

        <FeatureCatalogTable
          features={features}
          onEdit={openEditModal}
          onRefresh={loadFeatures}
        />
      </div>

      {featureModalOpen && (
        <FeatureModal
          feature={selectedFeature}
          onClose={closeModal}
          onRefresh={loadFeatures}
        />
      )}
    </main>
  );
}