import {
  pushBackLayer,
  goBackWithinPage,
  replaceTopBackLayer,
} from "@/lib/business/navigation";
import { CHECKOUT_FEATURES_PARAM } from "./catalog";

/* Opening and closing the panels, each with its own back-button layer. */
export function createFeatureNavigation({
  detailsFeature,
  setDetailsFeature,
  setFeatureTab,
  setActiveCategory,
  setSearchQuery,
  manageKey,
  setManageKey,
  configKey,
  setConfigKey,
  checkoutMode,
  setCheckoutMode,
  router,
  selected,
}) {
  function openDetails(feature) {
    if (detailsFeature?.key === feature.key) return;

    if (!detailsFeature) {
      pushBackLayer(() => setDetailsFeature(null), "features-details");
    }

    setDetailsFeature(feature);
  }

  function openAwaitingFeatures() {
    setFeatureTab("awaiting");
    setActiveCategory("all");
    setSearchQuery("");
  }

  function closeDetails() {
    goBackWithinPage(() => setDetailsFeature(null));
  }

  function openManage(key) {
    if (manageKey === key) return;

    if (!manageKey) {
      pushBackLayer(() => setManageKey(""), "features-manage");
    }

    setManageKey(key);
  }

  function closeManage() {
    goBackWithinPage(() => setManageKey(""));
  }

  function openConfig(key) {
    if (configKey === key) return;

    const close = () => setConfigKey("");

    /*
     * Opened from the Manage box: take over its back-button step. Closing it
     * with history.back() first would race the step added for the settings.
     */
    if (manageKey) {
      replaceTopBackLayer(close, "features-config");
      setManageKey("");
    } else if (!configKey) {
      pushBackLayer(close, "features-config");
    }

    setConfigKey(key);
  }

  function closeConfig() {
    goBackWithinPage(() => setConfigKey(""));
  }

  function openCheckout() {
    if (checkoutMode) return;

    pushBackLayer(() => {
      setCheckoutMode(false);
      const params = new URLSearchParams(window.location.search);
      params.delete("checkout");
      params.delete(CHECKOUT_FEATURES_PARAM);
      const q = params.toString();
      router.replace(q ? `?${q}` : window.location.pathname, { scroll: false });
    }, "features-checkout");
    setCheckoutMode(true);
    const params = new URLSearchParams(window.location.search);
    params.set("checkout", "1");
    if (selected.length) {
      params.set(CHECKOUT_FEATURES_PARAM, selected.join(","));
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  }

  function closeCheckout() {
    goBackWithinPage(() => {
      setCheckoutMode(false);
      const params = new URLSearchParams(window.location.search);
      params.delete("checkout");
      params.delete(CHECKOUT_FEATURES_PARAM);
      const q = params.toString();
      router.replace(q ? `?${q}` : window.location.pathname, { scroll: false });
    });
  }

  return {
    openDetails,
    openAwaitingFeatures,
    closeDetails,
    openManage,
    closeManage,
    openConfig,
    closeConfig,
    openCheckout,
    closeCheckout,
  };
}
