"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/use-confirm";
import { useTenantStore } from "@/lib/business/tenant-store";
import { CHECKOUT_FEATURES_PARAM, CONFIGURABLE } from "@/components/business/features/catalog";
import {
  FEATURE_UPGRADE_CHECKOUT_PARAM,
  FEATURE_UPGRADE_KEYS_PARAM,
  FEATURE_DETAILS_PARAM,
} from "@/lib/growth/feature-upgrade";
import { useFeatureCatalog } from "@/components/business/features/use-feature-catalog";
import { useBillingHistory } from "@/components/business/features/use-billing-history";
import { createFeatureNavigation } from "@/components/business/features/feature-navigation";
import { useSelectionSync } from "@/components/business/features/use-selection-sync";
import { useCheckoutSummary } from "@/components/business/features/use-checkout-summary";
import { useFeatureSections } from "@/components/business/features/use-feature-sections";
import { useSelectionCleanup } from "@/components/business/features/use-selection-cleanup";
import { createFeatureActions } from "@/components/business/features/feature-actions";
import { FeatureStats } from "@/components/business/features/feature-stats";
import { FeatureTabs } from "@/components/business/features/feature-tabs";
import { DiscoverToolbar } from "@/components/business/features/discover-toolbar";
import { AwaitingToolbar } from "@/components/business/features/awaiting-toolbar";
import { ManageToolbar } from "@/components/business/features/manage-toolbar";
import { FeatureGrid } from "@/components/business/features/feature-grid";
import { EmptyFeatures } from "@/components/business/features/empty-features";
import { isFeatureActive, inr } from "@/components/business/features/feature-utils";
import { ConfigPanel } from "@/components/business/features/config-panel";
import FeatureCheckout from "@/components/business/features/FeatureCheckout";
import { RequestStatus } from "@/components/business/features/request-status";
import { EmptyCheckout } from "@/components/business/features/empty-checkout";
import { DetailsDialog } from "@/components/business/features/details-dialog";
import { BillingHistoryDialog } from "@/components/business/features/billing-history-dialog";
import { PaymentSuccessDialog } from "@/components/business/features/payment-success-dialog";
import { SelectionBar } from "@/components/business/features/selection-bar";
import ListSkeleton from "@/components/common/list-skeleton";

export default function FeaturesPage() {
  const [confirm, confirmDialog] = useConfirm();

  const router = useRouter();

  const searchParams = useSearchParams();

  const tenant = useTenantStore((state) => state.tenant);

  const [featureTab, setFeatureTab] = useState(
    searchParams.get("tab") === "manage" ? "manage" : "discover",
  );

  const [busyKey, setBusyKey] = useState("");

  const [manageKey, setManageKey] = useState(searchParams.get("manage") || "");

  /* Kept in the URL, so returning from an order reopens the same panel. */
  useEffect(() => {
    const url = new URL(window.location.href);

    if (manageKey) {
      url.searchParams.set("manage", manageKey);
      url.searchParams.set("tab", "manage");
    } else url.searchParams.delete("manage");

    window.history.replaceState(window.history.state, "", url);
  }, [manageKey]);

  const [detailsFeature, setDetailsFeature] = useState(null);

  const [detailsConsumed, setDetailsConsumed] = useState(false);

  /* The chosen category keys; empty means every feature. "all" is accepted to reset. */
  const [activeCategory, setCategories] = useState([]);

  const setActiveCategory = (value) =>
    setCategories(Array.isArray(value) ? value : value === "all" ? [] : [value]);

  const [searchQuery, setSearchQuery] = useState("");

  const checkoutFeaturesParam = searchParams.get(CHECKOUT_FEATURES_PARAM);

  const [checkoutMode, setCheckoutMode] = useState(
    searchParams.get("checkout") === "1" ||
      searchParams.get(FEATURE_UPGRADE_CHECKOUT_PARAM) === "1" ||
      Boolean(checkoutFeaturesParam?.split(",").some((key) => key.trim())),
  );

  const upgradeKeysParam = searchParams.get(FEATURE_UPGRADE_KEYS_PARAM);

  const upgradeCheckout =
    searchParams.get(FEATURE_UPGRADE_CHECKOUT_PARAM) === "1";

  const [upgradeConsumed, setUpgradeConsumed] = useState(false);

  const detailsKeyParam = searchParams.get(FEATURE_DETAILS_PARAM);

  /*
   * Which configurable feature's panel is open below the grid. Cleared when the
   * feature stops being active, so turning a feature off can't leave its panel
   * on screen behind a now-unpaid feature.
   */
  const [configKey, setConfigKey] = useState("");

  /* Selection cart */
  const [selected, setSelected] = useState(() => {
    return checkoutFeaturesParam
      ? [
          ...new Set(
            checkoutFeaturesParam
              .split(",")
              .map((key) => key.trim())
              .filter(Boolean),
          ),
        ]
      : [];
  });

  const [submitting, setSubmitting] = useState(false);

  /* The congratulation screen after a payment that switched features on. */
  const [celebration, setCelebration] = useState(null);

  const [formError, setFormError] = useState("");

  /*
   * Coupon code for this payment - same platform codes the plan
   * checkout accepts. Optional: the panel works exactly as before when
   * it is left blank. The discount shown here is the server's price for
   * THIS cart (`validate-coupon` re-reads the catalog); submitting
   * sends the code again and the API re-prices it before writing the
   * row, so a stale display can never become a stale charge.
   */
  const [couponCode, setCouponCode] = useState("");

  const [coupon, setCoupon] = useState(null);

  const [couponLoading, setCouponLoading] = useState(false);

  const { features, pendingRequest, loading, load } = useFeatureCatalog();

  const {
    billingHistory,
    billingHistoryOpen,
    setBillingHistoryOpen,
    billingHistoryLoading,
    billingHistoryError,
    openBillingHistory,
  } = useBillingHistory();

  const {
    openDetails,
    openAwaitingFeatures,
    closeDetails,
    openManage,
    closeManage,
    openConfig,
    closeConfig,
    openCheckout,
    closeCheckout,
  } = createFeatureNavigation({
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
  });

  const { byKey } = useSelectionSync({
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
  });

  const {
    selectedFeatures,
    checkoutRequestStatus,
    checkoutRequestMeta,
    checkoutRequestFeatures,
    total,
    payable,
  } = useCheckoutSummary({ selected, byKey, pendingRequest, coupon });

  const { purchasedFeatures, pendingFeatures, sections } = useFeatureSections({
    features,
    loading,
    featureTab,
    setFeatureTab,
    tenant,
    activeCategory,
    searchQuery,
  });

  useSelectionCleanup({ configKey, byKey, closeConfig, setCoupon, selected });

  const { applyCouponCode, toggleSelect, handleCashfreeSuccess, deactivate } = createFeatureActions({
    couponCode,
    setCoupon,
    selected,
    setFormError,
    setCouponLoading,
    byKey,
    setSelected,
    setSubmitting,
    setCouponCode,
    setFeatureTab,
    load,
    closeCheckout,
    confirm,
    setBusyKey,
    closeManage,
    setCelebration,
  });

  return (
    <div
      className={`space-y-4 ${selected.length > 0 && !checkoutMode ? "pb-32" : "pb-8"}`}
    >
      {!checkoutMode && !loading && (
        <FeatureStats features={features} purchasedFeatures={purchasedFeatures} pendingFeatures={pendingFeatures} />
      )}

      {/* Keep awaiting, discover, and purchased features in separate views. */}
      {!checkoutMode && (
        <FeatureTabs
          featureTab={featureTab}
          setFeatureTab={setFeatureTab}
          features={features}
          pendingFeatures={pendingFeatures}
          openAwaitingFeatures={openAwaitingFeatures}
          purchasedFeatures={purchasedFeatures}
        />
      )}

      {loading ? (
        <ListSkeleton />
      ) : (
        <>
          {!checkoutMode && (
            <>
              {featureTab === "discover" ? (
                <DiscoverToolbar
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  features={features}
                  activeCategory={activeCategory}
                  setActiveCategory={setActiveCategory}
                />
              ) : featureTab === "awaiting" ? (
                <AwaitingToolbar
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                />
              ) : (
                <ManageToolbar
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  openBillingHistory={openBillingHistory}
                />
              )}

              {sections.length > 0 ? (
                <FeatureGrid
                  sections={sections}
                  selected={selected}
                  openDetails={openDetails}
                  manageKey={manageKey}
                  configKey={configKey}
                  closeConfig={closeConfig}
                  closeManage={closeManage}
                  openConfig={openConfig}
                  toggleSelect={toggleSelect}
                  busyKey={busyKey}
                  deactivate={deactivate}
                  openManage={openManage}
                />
              ) : (
                <EmptyFeatures
                  featureTab={featureTab}
                  setSearchQuery={setSearchQuery}
                  setActiveCategory={setActiveCategory}
                  setFeatureTab={setFeatureTab}
                />
              )}

              {/* =====================================================
              FEATURE CONFIG PANEL

              Customer Wallet and Membership depend on their feature being
              active, so their setup is opened from here rather than from a
              separate page. Gated on `active` as well as on configKey: the
              panel must never sit visible under a feature the tenant hasn't
              paid for.
          ===================================================== */}

              {configKey &&
                CONFIGURABLE[configKey] &&
                isFeatureActive(byKey[configKey]) && (
                  <ConfigPanel
                    configKey={configKey}
                    byKey={byKey}
                    closeConfig={closeConfig}
                  />
                )}
            </>
          )}

          {/* =====================================================
              PAYMENT PANEL
          ===================================================== */}

          {checkoutMode &&
            (selected.length > 0 ? (
              <FeatureCheckout
                features={selectedFeatures}
                selectedCount={selected.length}
                total={total}
                payable={payable}
                coupon={coupon}
                couponCode={couponCode}
                couponLoading={couponLoading}
                formError={formError}
                submitting={submitting}
                formatMoney={inr}
                onBack={closeCheckout}
                onFeatureClick={openDetails}
                onRemoveFeature={(feature) => {
                  toggleSelect(feature.key);
                  if (selected.length === 1) closeCheckout();
                }}
                onCouponCodeChange={(value) => {
                  setCouponCode(value);
                  setCoupon(null);
                  setFormError("");
                }}
                onApplyCoupon={applyCouponCode}
                onCashfreeSuccess={handleCashfreeSuccess}
                onClearOrder={() => {
                  setSelected([]);
                  setFormError("");
                  closeCheckout();
                }}
              />
            ) : (
              checkoutRequestMeta ? (
                <RequestStatus
                  checkoutRequestMeta={checkoutRequestMeta}
                  pendingRequest={pendingRequest}
                  checkoutRequestFeatures={checkoutRequestFeatures}
                  setFeatureTab={setFeatureTab}
                  checkoutRequestStatus={checkoutRequestStatus}
                  setActiveCategory={setActiveCategory}
                  setSearchQuery={setSearchQuery}
                  closeCheckout={closeCheckout}
                />
              ) : (
                <EmptyCheckout closeCheckout={closeCheckout} />
              )
            ))}
        </>
      )}

      <DetailsDialog
        detailsFeature={detailsFeature}
        closeDetails={closeDetails}
        pendingRequest={pendingRequest}
        setManageKey={setManageKey}
        setDetailsFeature={setDetailsFeature}
        toggleSelect={toggleSelect}
        selected={selected}
      />

      <BillingHistoryDialog
        billingHistoryOpen={billingHistoryOpen}
        setBillingHistoryOpen={setBillingHistoryOpen}
        billingHistoryLoading={billingHistoryLoading}
        billingHistoryError={billingHistoryError}
        openBillingHistory={openBillingHistory}
        billingHistory={billingHistory}
      />

      {selected.length > 0 && !checkoutMode && (
        <SelectionBar
          selected={selected}
          coupon={coupon}
          total={total}
          payable={payable}
          pendingRequest={pendingRequest}
          openAwaitingFeatures={openAwaitingFeatures}
          openCheckout={openCheckout}
        />
      )}

      {/* Billing note */}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        Prices are per year. Need help with payments? Contact support.
      </p>
      {confirmDialog}

      <PaymentSuccessDialog
        celebration={celebration}
        formatMoney={inr}
        onClose={() => {
          setCelebration(null);
          /* A full reload so the menus and modules pick up the new features, landing on Manage. */
          window.location.assign("/business/features?tab=manage");
        }}
      />
    </div>
  );
}
