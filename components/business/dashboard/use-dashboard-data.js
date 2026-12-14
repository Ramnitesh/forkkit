"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTenantStore } from "@/lib/business/tenant-store";
import { EMPTY_OVERVIEW } from "@/components/business/dashboard/format";

export default function useDashboardData(params) {
  const [stats, setStats] = useState({
    products: 0,
    orders: 0,
    revenue: { today: 0, yesterday: 0, week: 0, all: 0 },
    categories: 0,
  });

  const [recent, setRecent] = useState([]);
  const [analytics, setAnalytics] = useState({
    days: [],
    top: [],
  });

  const [overview, setOverview] = useState(EMPTY_OVERVIEW);
  const [upcoming, setUpcoming] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [inventoryAlerts, setInventoryAlerts] = useState(null);
  const [lowStock, setLowStock] = useState([]);
  const [modules, setModules] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);

  const [tenant, setTenant] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [revenuePeriod, setRevenuePeriod] = useState("all");
  const [showWelcome, setShowWelcome] = useState(false);
  const [showDemoNotice, setShowDemoNotice] = useState(false);
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");

  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 60 * 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (params && params.get("welcome")) {
      setShowWelcome(true);

      try {
        if (!localStorage.getItem("forkkit-demo-notice-seen")) {
          setShowDemoNotice(true);
          localStorage.setItem("forkkit-demo-notice-seen", "1");
        }
      } catch {
        // Storage can be unavailable in private browsing; still show it once.
        setShowDemoNotice(true);
      }
    }

    const t = localStorage.getItem("indocia-token");

    setDashboardLoading(true);
    setDashboardError("");

    fetch("/api/business/dashboard", {
      headers: {
        Authorization: `Bearer ${t}`,
      },
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Dashboard request failed");
        }

        return response.json();
      })
      .then((dashboard) => {
        const nextStats = dashboard.stats || {
          products: 0,
          orders: 0,
          revenue: { today: 0, week: 0, month: 0, all: 0 },
          categories: 0,
        };

        setStats(nextStats);

        /*
         * Old data should still look useful. If nothing happened today or
         * this week, open the revenue card on the first period that has a
         * number instead of leaving a big ₹0 on the dashboard.
         */
        const nextRevenue = nextStats.revenue || {};

        if (!Number(nextRevenue.today || 0) && Number(nextRevenue.month || 0)) {
          setRevenuePeriod("month");
        } else if (
          !Number(nextRevenue.today || 0) &&
          Number(nextRevenue.week || 0)
        ) {
          setRevenuePeriod("week");
        }

        setRecent(dashboard.recentOrders || []);

        setAnalytics(
          dashboard.analytics || {
            days: [],
            top: [],
          },
        );

        setOverview({ ...EMPTY_OVERVIEW, ...(dashboard.overview || {}) });
        setUpcoming(
          Array.isArray(dashboard.upcoming) ? dashboard.upcoming : [],
        );
        setOpenOrders(
          Array.isArray(dashboard.openOrders) ? dashboard.openOrders : [],
        );
        setInventoryAlerts(dashboard.inventoryAlerts || null);
        setLowStock(
          Array.isArray(dashboard.inventoryItems)
            ? dashboard.inventoryItems
            : [],
        );
        setModules(
          Array.isArray(dashboard.entitlements?.enabledModules)
            ? dashboard.entitlements.enabledModules
            : [],
        );
        setPermissions(
          Array.isArray(dashboard.permissions) ? dashboard.permissions : [],
        );
        setCurrentUser(dashboard.user || null);

        setTenant(dashboard.tenant || null);

        /*
         * The dashboard delivers the server-derived catalog entitlement
         * (resolved from active features). The old plan/subscription
         * payload was removed in the feature-entitlements migration.
         */
        const entitlement = dashboard.entitlements?.catalogEntitlement || null;

        setSubscription({
          catalogEntitlement: entitlement,
          storefrontPro: entitlement ? entitlement.tier !== "free" : undefined,
        });

        // Push the tenant into the central store for all business pages.
        useTenantStore.getState().setTenant(dashboard.tenant || null);
        setGoogleReviewUrl(
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            dashboard.tenant?.name && dashboard.tenant?.address
              ? `${dashboard.tenant?.name}, ${dashboard.tenant?.address}`
              : "",
          )}`,
        );
      })
      .catch((error) => {
        console.error("Dashboard loading error:", error);
        setDashboardError(
          "We could not load your dashboard right now. Please try again.",
        );
        toast.error("Dashboard load failed");
      })
      .finally(() => {
        setDashboardLoading(false);
      });
  }, [params, reloadKey]);

  return {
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
  };
}
