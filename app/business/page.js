"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ROOT_DOMAIN, getTenantUrl } from "@/lib/business/navigation";
import { toDisplayName } from "@/lib/core/display-name";
import { hasPermission } from "@/lib/auth/permissions";
import { canAccessBusinessRoute } from "@/lib/auth/business-route-access";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { getBusinessStatusLabel } from "@/lib/business/business-hours";
import { isAlwaysOpenTemplate } from "@/lib/business/business-capabilities";
import { DashboardCharts } from "@/components/business/dashboard/lazy";
import { getGreeting } from "@/components/business/dashboard/greeting";
import { getDashboardLabels } from "@/components/business/dashboard/labels";
import { getRevenueSummary } from "@/components/business/dashboard/revenue-summary";
import { getAttentionItems } from "@/components/business/dashboard/attention-items";
import { getSnapshotRows } from "@/components/business/dashboard/snapshot-rows";
import useDashboardData from "@/components/business/dashboard/use-dashboard-data";
import WelcomeBanner from "@/components/business/dashboard/welcome-banner";
import DemoNoticeDialog from "@/components/business/dashboard/demo-notice-dialog";
import LoadErrorAlert from "@/components/business/dashboard/load-error-alert";
import DashboardHeader from "@/components/business/dashboard/dashboard-header";
import InstallAppCard from "@/components/business/dashboard/install-app-card";
import PlanExpiredBanner from "@/components/business/dashboard/plan-expired-banner";
import GoogleReviewModal from "@/components/business/dashboard/google-review-modal";
import StorefrontQrModal from "@/components/business/dashboard/storefront-qr-modal";
import RevenueOverview from "@/components/business/dashboard/revenue-overview";
import CatalogueCard from "@/components/business/dashboard/catalogue-card";
import AttentionCard from "@/components/business/dashboard/attention-card";
import ScheduleCard from "@/components/business/dashboard/schedule-card";
import InventoryAlerts from "@/components/business/dashboard/inventory-alerts";
import RecentOrders from "@/components/business/dashboard/recent-orders";
import MyDayCard from "@/components/business/dashboard/my-day-card";

export default function BusinessDashboard() {
  const params = useSearchParams();

  const {
    stats,
    recent,
    analytics,
    overview,
    upcoming,
    openOrders,
    inventoryAlerts,
    lowStock,
    modules,
    permissions,
    currentUser,
    tenant,
    subscription,
    dashboardLoading,
    dashboardError,
    setReloadKey,
    revenuePeriod,
    setRevenuePeriod,
    showWelcome,
    setShowWelcome,
    showDemoNotice,
    setShowDemoNotice,
    googleReviewUrl,
    setGoogleReviewUrl,
    clock,
  } = useDashboardData(params);

  const [hideExpiredBanner, setHideExpiredBanner] = useState(false);
  const [showGoogleReview, setShowGoogleReview] = useState(false);
  const [showStorefrontQR, setShowStorefrontQR] = useState(false);
  const [generatedGoogleReviewUrl, setGeneratedGoogleReviewUrl] = useState("");
  // Drawn once, so the greeting does not change every time the page redraws.
  const [greetingPick] = useState(() => Math.random());

  const isSalon =
    tenant?.template === "salon" ||
    tenant?.templateType === "salon" ||
    tenant?.type === "salon";

  // Salons, spas and pet groomers sell services: the same set the header uses.
  const isService = [
    tenant?.template,
    tenant?.templateType,
    tenant?.type,
  ].some(isServiceTemplate);

  const labels = getDashboardLabels(isService, isSalon);

  const showOpenOrders = upcoming.length === 0 && openOrders.length > 0;
  const scheduleRecords = showOpenOrders ? openOrders : upcoming;
  const scheduleCount = showOpenOrders
    ? overview.openOrderRecords
    : overview.upcomingBookings;
  const scheduleLabel = showOpenOrders ? "Upcoming orders" : labels.upcoming;
  const scheduleHint = showOpenOrders
    ? "Not completed · Latest first"
    : "Not completed · Review schedule";
  const scheduleSubtitle = showOpenOrders
    ? "Not completed · Latest first"
    : "Not completed · Earliest first";
  const scheduleHref = showOpenOrders
    ? "/business/orders"
    : "/business/orders?type=booking";

  /*
   * The same permission + feature gates the sidebar uses. A staff member
   * cannot be sent to a page they are not allowed to open, and a module
   * the business has not activated never shows up as an alert.
   */
  const accessUser = currentUser ? { ...currentUser, permissions } : null;

  const can = (moduleKey) => hasPermission(accessUser, moduleKey, "read");
  const hasModule = (key) => modules.includes(key);

  /* Features are billing/marketplace surfaces - staff never see their links. */
  const canManageFeatures = canAccessBusinessRoute(
    "/business/features",
    accessUser,
  );

  const isStaff = currentUser?.role === "staff";
  const canViewOrders = can("orders");
  const canViewCustomers = hasModule("customers") && can("customers");
  const canViewWallet = hasModule("customerWallet") && can("wallet");
  const canViewMembership = hasModule("membership") && can("membership");
  const canViewInventory = hasModule("inventory") && can("inventory");
  const canViewResources = hasModule("bookings") && can("resources");
  const returnsEnabled = Boolean(tenant?.returnSettings?.enabled);

  /* =========================================================
     SUBSCRIPTION / PLAN CTA + REVENUE PERIOD
  ========================================================= */

  const plan = subscription || {};

  const planIsExpired = Boolean(plan.isExpired);

  /* Paid-vs-free comes from the single derived `storefrontPro` flag. */
  const planIsFree = !(plan.storefrontPro === true);

  const {
    revenuePeriods,
    revenueComparison,
    revenueMetrics,
    revenuePeriodLabel,
  } = getRevenueSummary({
    stats,
    overview,
    revenuePeriod,
    hasModule,
    labels,
  });

  const inventoryAlertCount = inventoryAlerts
    ? Number(inventoryAlerts.total || 0)
    : 0;

  const attentionItems = getAttentionItems({
    overview,
    canViewOrders,
    canViewInventory,
    canViewWallet,
    returnsEnabled,
    showOpenOrders,
    inventoryAlertCount,
    labels,
  });

  const snapshotRows = getSnapshotRows({
    stats,
    overview,
    labels,
    can,
    canViewMembership,
    canViewResources,
  });

  const hasAnyActivity =
    stats.orders > 0 || stats.products > 0 || overview.totalCustomers > 0;

  const showCustomersSnapshot =
    canViewCustomers &&
    (overview.totalCustomers > 0 || overview.newCustomers > 0);

  /* Staff see their own work: no customers or catalogue figures on their dashboard. */
  const showCatalogueCard = !isStaff && (snapshotRows.length > 0 || showCustomersSnapshot);

  /*
   * Empty dashboard cards are noise: hide the schedule card when there is
   * neither a booking feature nor records to show, and hide the attention
   * card when the business has no records/activity at all.
   */
  const showScheduleCard =
    canViewOrders && (scheduleRecords.length > 0 || hasModule("bookings"));

  /* Staff see their own day: no business-wide attention list. */
  const showAttentionCard = !isStaff && (attentionItems.length > 0 || hasAnyActivity);

  const now = clock;

  const hour = now.getHours();

  const greeting = getGreeting(hour, greetingPick);

  const firstName = toDisplayName(currentUser?.name).split(" ")[0];

  const todayLabel = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const businessStatusLabel =
    !tenant || isAlwaysOpenTemplate(tenant.industry || tenant.template)
      ? "Open 24 hours"
      : tenant.businessHours
        ? getBusinessStatusLabel(tenant.businessHours, now).label
        : "Hours not set";

  const storefrontUrl = tenant ? getTenantUrl(tenant.slug, "/") : "";

  /* Top-card button label: the link it opens, without the protocol, as www.<host>. */
  const storefrontLinkLabel = (() => {
    if (!tenant?.slug) return labels.openStorefront;

    const bare = storefrontUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

    const host =
      bare && !bare.startsWith("/")
        ? bare.split("/")[0]
        : `${tenant.slug}.${ROOT_DOMAIN}`;

    return host.startsWith("www.") ? host : `www.${host}`;
  })();

  const openStorefront = () => {
    if (typeof window === "undefined" || !storefrontUrl) return;
    window.open(storefrontUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="w-full">
      {/* =====================================================
          WELCOME
      ====================================================== */}

      {showWelcome && (
        <WelcomeBanner
          isSalon={isSalon}
          isService={isService}
          labels={labels}
          setShowWelcome={setShowWelcome}
        />
      )}

      <DemoNoticeDialog
        showDemoNotice={showDemoNotice}
        setShowDemoNotice={setShowDemoNotice}
      />

      {dashboardError && (
        <LoadErrorAlert
          dashboardError={dashboardError}
          setReloadKey={setReloadKey}
        />
      )}

      {/* =====================================================
          HEADER
      ====================================================== */}

      <InstallAppCard />

      <DashboardHeader
        todayLabel={todayLabel}
        tenant={tenant}
        businessStatusLabel={businessStatusLabel}
        overview={overview}
        greeting={greeting}
        firstName={firstName}
        dashboardLoading={dashboardLoading}
        labels={labels}
        storefrontUrl={storefrontUrl}
        storefrontLinkLabel={storefrontLinkLabel}
        openStorefront={openStorefront}
        isService={isService}
        can={can}
        canViewOrders={canViewOrders}
        canViewCustomers={canViewCustomers && !isStaff}
        canViewInventory={canViewInventory}
        setShowStorefrontQR={setShowStorefrontQR}
        setShowGoogleReview={setShowGoogleReview}
        isStaff={isStaff}
      />

      {/* =====================================================
          PLAN EXPIRED NOTICE
      ====================================================== */}

      {planIsExpired && !hideExpiredBanner && (
        <PlanExpiredBanner
          plan={plan}
          canManageFeatures={canManageFeatures}
          setHideExpiredBanner={setHideExpiredBanner}
        />
      )}
      {/* GOOGLE REVIEW QR POPUP */}
      {showGoogleReview && (
        <GoogleReviewModal
          tenant={tenant}
          googleReviewUrl={googleReviewUrl}
          setGoogleReviewUrl={setGoogleReviewUrl}
          generatedGoogleReviewUrl={generatedGoogleReviewUrl}
          setGeneratedGoogleReviewUrl={setGeneratedGoogleReviewUrl}
          setShowGoogleReview={setShowGoogleReview}
        />
      )}

      {/* STOREFRONT QR MODAL */}
      {showStorefrontQR && tenant && (
        <StorefrontQrModal
          tenant={tenant}
          labels={labels}
          storefrontUrl={storefrontUrl}
          setShowStorefrontQR={setShowStorefrontQR}
        />
      )}

      {/* =====================================================
          STATS
      ====================================================== */}

      {/* Staff see their own day and work, never the business's revenue. */}
      {isStaff && <MyDayCard />}

      {!isStaff && <RevenueOverview
        stats={stats}
        labels={labels}
        revenuePeriod={revenuePeriod}
        setRevenuePeriod={setRevenuePeriod}
        revenuePeriods={revenuePeriods}
        revenueComparison={revenueComparison}
        revenueMetrics={revenueMetrics}
        revenuePeriodLabel={revenuePeriodLabel}
      />}

      {showCatalogueCard && (
        <CatalogueCard
          snapshotRows={snapshotRows}
          showCustomersSnapshot={showCustomersSnapshot}
          overview={overview}
        />
      )}

      {/* =====================================================
          NEEDS ATTENTION
      ====================================================== */}

      {showAttentionCard && (
        <AttentionCard
          overview={overview}
          attentionItems={attentionItems}
          hasAnyActivity={hasAnyActivity}
        />
      )}

      {/* =====================================================
          QR / UPCOMING
      ====================================================== */}

      <div className="mb-4 grid gap-3 lg:grid-cols-12">
        {showScheduleCard && (
          <ScheduleCard
            scheduleLabel={scheduleLabel}
            scheduleSubtitle={scheduleSubtitle}
            scheduleHref={scheduleHref}
            scheduleRecords={scheduleRecords}
            canViewOrders={canViewOrders}
            isService={isService}
          />
        )}
      </div>

      {/* =====================================================
          INVENTORY ALERTS
      ====================================================== */}

      {canViewInventory && inventoryAlertCount > 0 && (
        <InventoryAlerts
          inventoryAlerts={inventoryAlerts}
          lowStock={lowStock}
        />
      )}

      {/* =====================================================
          TREND
      ====================================================== */}

      {!isStaff && (analytics?.days?.length || 0) > 0 && stats.orders > 0 && (
        <div className="mb-4">
          <DashboardCharts
            analytics={analytics}
            hasOrders={stats.orders > 0}
            isService={isService}
            type="trend"
          />
        </div>
      )}

      {/* =====================================================
          BOTTOM SECTION
      ====================================================== */}

      {!isStaff && ((analytics?.top?.length || 0) > 0 || recent.length > 0) && (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {/* TOP PRODUCTS / SERVICES (a staff dashboard has neither this nor recent records) */}

          <DashboardCharts analytics={analytics} isService={isService} type="top" />

          {/* RECENT ORDERS / APPOINTMENTS */}

          {recent.length > 0 && (
            <RecentOrders
              recent={recent}
              labels={labels}
              isService={isService}
              canViewOrders={canViewOrders}
            />
          )}
        </div>
      )}
    </div>
  );
}
