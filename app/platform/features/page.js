"use client";

import { useCallback, useEffect, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import FeatureCatalogTable from "@/components/platform/ui/FeatureCatalogTable";
import FeatureModal from "@/components/platform/ui/FeatureModal";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function PlatformFeaturesPage() {
  const [features, setFeatures] = useState([]);

  const [selectedFeature, setSelectedFeature] = useState(null);

  const [featureModalOpen, setFeatureModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadFeatures = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const data = await platformApi("features");

      setFeatures(data.features || []);
    } catch (err) {
      console.error("Features load error:", err);

      setError(err?.message || "Unable to load the feature catalog.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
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
        title="Features &amp; Pricing"
        description="Control what each feature costs, and turn features on or off for every business"
        onRefresh={() => loadFeatures(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <FeatureCatalogTable
        features={features}
        onEdit={openEditModal}
        onRefresh={() => loadFeatures(false)}
      />

      {featureModalOpen && (
        <FeatureModal
          feature={selectedFeature}
          onClose={closeModal}
          onRefresh={() => loadFeatures(false)}
        />
      )}
    </main>
  );
}
