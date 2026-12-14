"use client";

import { useMemo, useEffect } from "react";
import {
  resolveUpgradeFeatureKeys,
  consumeUpgradeParams,
  FEATURE_DETAILS_PARAM,
  FEATURE_UPGRADE_PATH,
} from "@/lib/growth/feature-upgrade";
import { CHECKOUT_FEATURES_PARAM } from "./catalog";
import { turnsOnWithoutPayment } from "./feature-utils";

/* Keeps the selection, the URL and deep links in step with the catalog. */
export function useSelectionSync({
  features,
  loading,
  setSelected,
  checkoutMode,
  selected,
  router,
  upgradeConsumed,
  upgradeKeysParam,
  upgradeCheckout,
  openCheckout,
  setUpgradeConsumed,
  searchParams,
  detailsConsumed,
  detailsKeyParam,
  setDetailsFeature,
  setDetailsConsumed,
}) {
  /*
   * Lookup by key over the catalog the server returned - it carries the
   * per-tenant `state` and `activation` the cards render from.
   */
  const byKey = useMemo(
    () => Object.fromEntries(features.map((f) => [f.key, f])),
    [features],
  );

  useEffect(() => {
    if (loading) return;

    setSelected((current) => {
      const valid = current.filter(
        (key) =>
          byKey[key] &&
          !byKey[key].isBase &&
          byKey[key].state !== "pending" &&
          !turnsOnWithoutPayment(byKey[key], byKey),
      );

      return valid.length === current.length ? current : valid;
    });
  }, [loading, byKey]);

  useEffect(() => {
    if (!checkoutMode) return;

    const params = new URLSearchParams(window.location.search);
    params.set("checkout", "1");

    if (selected.length) {
      params.set(CHECKOUT_FEATURES_PARAM, selected.join(","));
    } else {
      params.delete(CHECKOUT_FEATURES_PARAM);
    }

    router.replace(`?${params.toString()}`, { scroll: false });
  }, [checkoutMode, selected, router]);

  useEffect(() => {
    if (upgradeConsumed || loading || !upgradeKeysParam) return;

    const activeKeys = Object.entries(byKey)
      .filter(([, feature]) => ["active", "pending"].includes(feature?.state))
      .map(([key]) => key);

    const keys = resolveUpgradeFeatureKeys(upgradeKeysParam, activeKeys).filter(
      (key) =>
        byKey[key] &&
        !byKey[key].isBase &&
        !turnsOnWithoutPayment(byKey[key], byKey),
    );

    if (keys.length) {
      setSelected((current) => {
        const merged = [...current];

        keys.forEach((key) => {
          if (!merged.includes(key)) merged.push(key);
        });

        return merged;
      });

      if (upgradeCheckout) {
        openCheckout();

        window.setTimeout(() => {
          document
            .getElementById("feature-payment")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
      }
    }

    setUpgradeConsumed(true);

    const nextUrl = consumeUpgradeParams(searchParams);
    if (upgradeCheckout) {
      const nextParams = new URLSearchParams(nextUrl.split("?")[1] || "");
      nextParams.set("checkout", "1");
      router.replace(`?${nextParams.toString()}`, { scroll: false });
    } else {
      router.replace(nextUrl, { scroll: false });
    }
  }, [
    upgradeConsumed,
    loading,
    upgradeKeysParam,
    upgradeCheckout,
    byKey,
    searchParams,
    router,
  ]);

  /*
   * Deep link from other workspaces (e.g. the POS "Add customer" dialog when
   * the Customers feature is off): open that feature's own "Feature details"
   * panel, then strip the parameter so a refresh doesn't reopen it.
   */
  useEffect(() => {
    if (detailsConsumed || loading || !detailsKeyParam) return;

    const feature = byKey[detailsKeyParam];

    if (feature) setDetailsFeature(feature);
    setDetailsConsumed(true);

    const params = new URLSearchParams(searchParams.toString());
    params.delete(FEATURE_DETAILS_PARAM);
    const query = params.toString();

    router.replace(
      query ? `${FEATURE_UPGRADE_PATH}?${query}` : FEATURE_UPGRADE_PATH,
      {
        scroll: false,
      },
    );
  }, [detailsConsumed, loading, detailsKeyParam, byKey, searchParams, router]);

  return { byKey };
}
