"use client";

import { useMemo, useEffect } from "react";
import { Check, Clock3, Building2, Sparkles, Layers } from "lucide-react";
import { getBusinessTypeLabel, getRecommendedFeatures } from "@/lib/business/industry-setup";
import { getTemplateLabel } from "@/lib/storefront/templates";
import {
  isPurchasedFeature,
  featureSortRank,
  featureMatchesQuery,
  isDiscoverableFeature,
} from "./feature-utils";
import { FEATURE_CATEGORIES, POPULAR_FEATURE_KEYS } from "./catalog";

export function useFeatureSections({
  features,
  loading,
  featureTab,
  setFeatureTab,
  tenant,
  activeCategory,
  searchQuery,
}) {
  /* Purchased = an activation row exists, or the free base feature. */
  const purchasedFeatures = useMemo(
    () => features.filter(isPurchasedFeature),
    [features],
  );

  const pendingFeatures = useMemo(
    () => features.filter((feature) => feature.state === "pending"),
    [features],
  );

  useEffect(() => {
    if (!loading && featureTab === "awaiting" && pendingFeatures.length === 0) {
      setFeatureTab("discover");
    }
  }, [featureTab, loading, pendingFeatures.length]);

  /*
   * The tenant's industry comes from the business layout's tenant store.
   * Legacy tenants without an industry fall back to their storefront template
   * so they still get a sensible industry-based section.
   */
  const industryKey = tenant?.industry || tenant?.template || "";

  const industryLabel = getBusinessTypeLabel(
    tenant?.industry,
    tenant?.industrySetup,
    tenant?.template ? getTemplateLabel(tenant.template) : "your industry",
  );

  const industryFeatureKeys = useMemo(
    () => getRecommendedFeatures(industryKey),
    [industryKey],
  );

  /*
   * One list of sections drives all views so every card is rendered exactly
   * the same way. Discover has three sections, Awaiting shows pending
   * requests, and Manage shows the tenant's purchased features.
   */
  const sections = useMemo(() => {
    const chosen = FEATURE_CATEGORIES.filter((item) =>
      activeCategory.includes(item.key),
    );
    const query = searchQuery.trim().toLowerCase();
    const byRank = (a, b) => featureSortRank(a) - featureSortRank(b);

    if (featureTab === "manage") {
      const owned = purchasedFeatures
        .filter((feature) => featureMatchesQuery(feature, query))
        .sort(byRank);

      return owned.length
        ? [
            {
              id: "owned",
              title: "Your features",
              description:
                "Everything currently active, or previously purchased and available to bring back.",
              Icon: Check,
              features: owned,
            },
          ]
        : [];
    }

    if (featureTab === "awaiting") {
      const awaiting = pendingFeatures
        .filter((feature) => featureMatchesQuery(feature, query))
        .sort(byRank);

      return awaiting.length
        ? [
            {
              id: "awaiting",
              title: "Awaiting confirmation",
              description:
                "Features included in your submitted payment requests.",
              Icon: Clock3,
              features: awaiting,
            },
          ]
        : [];
    }

    const matchesFilters = (feature) =>
      (!chosen.length ||
        chosen.some((item) => item.featureKeys?.includes(feature.key))) &&
      featureMatchesQuery(feature, query);
    const available = features.filter(
      (feature) => isDiscoverableFeature(feature) && matchesFilters(feature),
    );

    const industry = available.filter((feature) =>
      industryFeatureKeys.includes(feature.key),
    );
    const recommended = available.filter(
      (feature) =>
        POPULAR_FEATURE_KEYS.includes(feature.key) &&
        !industryFeatureKeys.includes(feature.key),
    );
    const other = available.filter(
      (feature) =>
        !POPULAR_FEATURE_KEYS.includes(feature.key) &&
        !industryFeatureKeys.includes(feature.key),
    );

    return [
      {
        id: "industry",
        title: `Recommended for ${industryLabel}`,
        description: `Features that fit how ${industryLabel} businesses work.`,
        Icon: Building2,
        features: industry.sort(byRank),
      },
      {
        id: "recommended",
        title: "Popular add-ons",
        description: "Useful tools to help your business grow.",
        Icon: Sparkles,
        features: recommended.sort(byRank),
      },
      {
        id: "other",
        title: "Explore more",
        description: "Additional tools you can add when you need them.",
        Icon: Layers,
        features: other.sort(byRank),
      },
    ].filter((section) => section.features.length);
  }, [
    activeCategory,
    features,
    featureTab,
    industryFeatureKeys,
    industryLabel,
    pendingFeatures,
    purchasedFeatures,
    searchQuery,
  ]);

  const visibleCount = sections.reduce(
    (sum, section) => sum + section.features.length,
    0,
  );

  return { purchasedFeatures, pendingFeatures, sections };
}
