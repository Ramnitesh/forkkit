"use client";

import { useCallback, useEffect, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import { FEATURES } from "@/lib/modules";
import FeatureCatalogTable from "@/components/platform/ui/FeatureCatalogTable";
import FeatureModal from "@/components/platform/ui/FeatureModal";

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
   * FEATURES catalog from lib/modules.js is used as the source of truth
   * for available features. Individual tenant activations are managed
   * via the feature entitlements system (tenant-enabledModules).
   *
   * The platform API was removed during plan-to-entitlements migration.
   * Features are now the single source of truth for premium feature access.
   */
  const loadFeatures = useCallback(() => {
    setError("");
  }, []);

  useEffect(() => {
    loadFeatures();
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
    return <LoadingState cards={3} />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Features & Pricing"
        description="Control what each feature costs, and turn features on or off for every business"
        onRefresh={() => loadFeatures()}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6">
        <p className="text-sm text-muted-footer">
          Features are now managed per-tenant via the feature entitlements system.
          The catalog below lists all available features that can be activated
          for individual businesses. Historical platform plan gates have been
          removed; use the tenant feature configuration to enable/disable features.
        </p>

        <p className="mt-2 text-xs text-muted-foreground">
          Total available features: {features.length}
        </p>

        <FeatureCatalogTable
          features={features}
          onEdit={openEditModal}
        />
      </div>

      {featureModalOpen && (
        <FeatureModal
          feature={selectedFeature}
          onClose={closeModal}
        />
      )}
    </main>
  );
}