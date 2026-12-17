"use client";

import ErrorAlert from "@/components/common/error-alert";
import { useCallback, useEffect, useState } from "react";

import PageHeader from "@/components/common/page-header";
import StatCard from "@/components/common/stat-card";
import PageSkeleton from "@/components/common/page-skeleton";
import { FEATURES } from "@/lib/business/modules";
import FeatureCatalogTable from "@/components/platform/ui/FeatureCatalogTable";
import FeatureModal from "@/components/platform/ui/FeatureModal";
import { platformApi } from "@/components/platform/ui/platformApi";

/* Sum of the yearly prices of a group of features, e.g. "₹12,000". */
function formatPrice(group) {
  const total = group.reduce((sum, f) => sum + (Number(f.yearlyPrice) || 0), 0);
  return `₹${total.toLocaleString("en-IN")}`;
}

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
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Total features", null],
            ["Available to buy", "available"],
            ["Hidden", "hidden"],
            ["Turned off", "disabled"],
          ].map(([label, status]) => {
            const group = status ? features.filter((f) => f.status === status) : features;
            return <StatCard key={label} large label={label} value={group.length} hint={`${formatPrice(group)} / year`} />;
          })}
          <StatCard large label="Active in stores" value={features.reduce((sum, f) => sum + (Number(f.activeTenants) || 0), 0)} />
        </div>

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