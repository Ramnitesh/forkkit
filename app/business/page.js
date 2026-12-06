"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ROOT_DOMAIN, getTenantUrl, openAppRoute } from "@/lib/navigation";
import { toDisplayName } from "@/lib/display-name";
import { withReturnTo } from "@/lib/invoice-share";
import { toast } from "sonner";

import {
  Package,
  ClipboardList,
  IndianRupee,
  Users,
  Copy,
  Share2,
  ExternalLink,
  MessageCircle,
  X,
  Sparkles,
  Crown,
  Bell,
  Star,
  AlertTriangle,
  RotateCcw,
  Settings2,
  CalendarClock,
  CalendarDays,
  Clock,
  Boxes,
  Wallet,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  PackagePlus,
  CalendarPlus,
  FolderTree,
  Armchair,
  UserPlus,
} from "lucide-react";
import { useTenantStore } from "@/lib/tenant-store";
import { hasPermission } from "@/lib/permissions";
import { canAccessBusinessRoute } from "@/lib/business-route-access";
import { getBusinessStatusLabel } from "@/lib/business-hours";
import { isAlwaysOpenTemplate } from "@/lib/business-capabilities";

const DownloadMenuQR = dynamic(
  () => import("@/components/ui/download-menu-qr"),
  {
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-lg bg-muted" />,
  },
);

const DashboardCharts = dynamic(
  () => import("@/components/business/dashboard-charts"),
  {
    ssr: false,
    loading: () => <div className="h-56 rounded-lg bg-muted" />,
  },
);

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const EMPTY_OVERVIEW = {
  ordersToday: 0,
  ordersThisMonth: 0,
  recordCounts: {
    today: { orders: 0, bookings: 0 },
    week: { orders: 0, bookings: 0 },
    month: { orders: 0, bookings: 0 },
    all: { orders: 0, bookings: 0 },
    previous: {
      today: { orders: 0, bookings: 0 },
      week: { orders: 0, bookings: 0 },
      month: { orders: 0, bookings: 0 },
    },
  },
  openOrders: 0,
  unpaidOrders: 0,
  unpaidAmount: 0,
  upcomingBookings: 0,
  openOrderRecords: 0,
  lastOrderAt: null,
  totalCustomers: 0,
  newCustomers: 0,
  walletBalance: 0,
  loyaltyPoints: 0,
  activeMembers: 0,
  pendingTopups: 0,
  openReturns: 0,
  unreadNotifications: 0,
};

const formatSlot = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

const formatShortDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
};

const itemSummary = (items) => {
  const list = Array.isArray(items) ? items.filter((item) => item?.name) : [];

  if (!list.length) return "";

  const first = list[0].name;
  const extra = list.length - 1;

  return extra > 0 ? `${first} +${extra} more` : first;
};

export default function BusinessDashboard() {
  const params = useSearchParams();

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
  const [revenuePeriod, setRevenuePeriod] = useState("today");
  const [hideExpiredBanner, setHideExpiredBanner] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showDemoNotice, setShowDemoNotice] = useState(false);
  const [showGoogleReview, setShowGoogleReview] = useState(false);
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [generatedGoogleReviewUrl, setGeneratedGoogleReviewUrl] = useState("");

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

  const isSalon =
    tenant?.template === "salon" ||
    tenant?.templateType === "salon" ||
    tenant?.type === "salon";

  const labels = {
    firstStat: isSalon ? "Services" : "Products",
    secondStat: isSalon ? "Appointments" : "Orders",
    fourthStat: isSalon ? "Service Categories" : "Categories",

    addFirst: isSalon ? "Add services" : "Add products",

    recentTitle: isSalon ? "Recent appointments" : "Recent orders",

    noRecent: isSalon ? "No appointments yet." : "No orders yet.",

    shareTitle: "Share your business",

    shareDescription: isSalon
      ? "Add your salon link to Instagram bio, Google profile, WhatsApp, or share it directly with customers."
      : "Add to Instagram bio, Google profile, or share directly with customers.",

    qrDescription: isSalon
      ? "Print this QR for your salon counter"
      : "Print this QR for your shop counter",

    openStorefront: isSalon ? "View salon" : "View storefront",

    ordersToday: isSalon ? "Appointments today" : "Orders today",
    upcoming: isSalon ? "Upcoming appointments" : "Upcoming bookings",
    openRecords: isSalon ? "Open appointments" : "Open orders",
    bookingRecords: isSalon ? "Appointments" : "Bookings",
  };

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

  const revenueByPeriod = (period) =>
    typeof stats.revenue === "object" && stats.revenue !== null
      ? Number(stats.revenue?.[period] || 0)
      : Number(stats.revenue || 0);

  const revenuePeriods = [
    { key: "today", label: "Today" },
    { key: "week", label: "7 days" },
    { key: "month", label: "Month" },
    { key: "all", label: "All" },
  ];

  const revenueValue = inr(revenueByPeriod(revenuePeriod));

  const recordPeriodCounts = overview.recordCounts?.[revenuePeriod] || {
    orders: 0,
    bookings: 0,
  };

  const revenueComparison = {
    today: { previous: "yesterday", label: "yesterday" },
    week: { previous: "prevWeek", label: "previous 7 days" },
    month: { previous: "lastMonth", label: "last month" },
  }[revenuePeriod];

  const revenuePrevious = revenueComparison
    ? revenueByPeriod(revenueComparison.previous)
    : 0;

  const revenueDelta =
    revenueComparison && revenuePrevious > 0
      ? ((revenueByPeriod(revenuePeriod) - revenuePrevious) / revenuePrevious) *
        100
      : null;

  const recordDelta = (kind) => {
    if (!revenueComparison) return null;

    const previous = Number(
      overview.recordCounts?.previous?.[revenuePeriod]?.[kind] || 0,
    );

    return previous > 0
      ? ((Number(recordPeriodCounts[kind] || 0) - previous) / previous) * 100
      : null;
  };

  const revenueMetrics = [
    {
      key: "revenue",
      icon: IndianRupee,
      label: "Revenue",
      value: revenueValue,
      delta: revenueDelta,
    },
    {
      key: "orders",
      icon: ClipboardList,
      label: "Orders",
      value: Number(recordPeriodCounts.orders || 0),
      delta: recordDelta("orders"),
    },
    ...(hasModule("bookings")
      ? [
          {
            key: "bookings",
            icon: CalendarClock,
            label: labels.bookingRecords,
            value: Number(recordPeriodCounts.bookings || 0),
            delta: recordDelta("bookings"),
          },
        ]
      : []),
  ];

  const revenuePeriodLabel =
    revenuePeriods.find((period) => period.key === revenuePeriod)?.label ||
    "Revenue";

  const inventoryAlertCount = inventoryAlerts
    ? Number(inventoryAlerts.total || 0)
    : 0;

  const attentionItems = [
    {
      key: "open",
      show: canViewOrders && overview.openOrders > 0,
      icon: ClipboardList,
      label: labels.openRecords,
      count: overview.openOrders,
      hint: "Still need action",
      href: "/business/orders",
    },
    {
      key: "today",
      show: canViewOrders && overview.ordersToday > 0,
      icon: Clock,
      label: "Today's orders",
      count: overview.ordersToday,
      hint: "Review today's queue",
      href: "/business/orders",
    },
    {
      key: "unpaid",
      show: canViewOrders && overview.unpaidOrders > 0,
      icon: IndianRupee,
      label: "Payment pending",
      count: overview.unpaidOrders,
      hint:
        overview.unpaidAmount > 0
          ? `${inr(overview.unpaidAmount)} to collect`
          : "Unpaid or partly paid",
      href: "/business/orders?pay=unpaid",
    },
    {
      key: "upcoming",
      show: canViewOrders && !showOpenOrders && overview.upcomingBookings > 0,
      icon: CalendarClock,
      label: labels.upcoming,
      count: overview.upcomingBookings,
      hint: "Not completed • Review schedule",
      href: "/business/orders?type=booking",
    },
    {
      key: "stock",
      show: canViewInventory && inventoryAlertCount > 0,
      icon: Boxes,
      label: "Stock alerts",
      count: inventoryAlertCount,
      hint: "Low stock or expiring",
      href: "/business/inventory",
    },
    {
      key: "returns",
      show: canViewOrders && returnsEnabled && overview.openReturns > 0,
      icon: RotateCcw,
      label: "Return requests",
      count: overview.openReturns,
      hint: "Waiting for your reply",
      href: "/business/returns",
    },
    {
      key: "topups",
      show: canViewWallet && overview.pendingTopups > 0,
      icon: Wallet,
      label: "Wallet top-ups",
      count: overview.pendingTopups,
      hint: "Approve or reject",
      href: "/business/wallet",
    },
  ].filter((item) => item.show);

  const snapshotRows = [
    {
      key: "categories",
      show: can("products"),
      icon: FolderTree,
      label: labels.fourthStat,
      value: stats.categories,
      href: "/business/categories",
    },
    {
      key: "products",
      show: can("products"),
      icon: Package,
      label: labels.firstStat,
      value: stats.products,
      href: "/business/products",
    },
    {
      key: "members",
      show: canViewMembership,
      icon: Crown,
      label: "Membership",
      value: overview.activeMembers,
      href: "/business/membership",
    },
    {
      key: "resources",
      show: canViewResources,
      icon: Armchair,
      label: "Resources",
      value: stats.resources,
      href: "/business/resources",
    },
  ].filter((row) => row.show);

  const hasAnyActivity =
    stats.orders > 0 || stats.products > 0 || overview.totalCustomers > 0;

  const showCustomersSnapshot =
    canViewCustomers &&
    (overview.totalCustomers > 0 || overview.newCustomers > 0);

  const showCatalogueCard = snapshotRows.length > 0 || showCustomersSnapshot;

  /*
   * Empty dashboard cards are noise: hide the schedule card when there is
   * neither a booking feature nor records to show, and hide the attention
   * card when the business has no records/activity at all.
   */
  const showScheduleCard =
    canViewOrders && (scheduleRecords.length > 0 || hasModule("bookings"));

  const showAttentionCard = attentionItems.length > 0 || hasAnyActivity;

  const now = clock;

  const hour = now.getHours();

  const getGreeting = (hour) => {
    const greetings =
      hour < 5
        ? [
            "Working late?",
            "Burning the midnight oil?",
            "Hope you had a great day",
          ]
        : hour < 12
          ? [
              "Good morning",
              "Rise and shine",
              "Have a great morning",
              "Ready for a great day?",
            ]
          : hour < 17
            ? [
                "Good afternoon",
                "Hope your day is going well",
                "Keep up the great work",
              ]
            : hour < 21
              ? [
                  "Good evening",
                  "Hope you're having a great evening",
                  "Winding down the day?",
                ]
              : ["Good night", "Still going strong?", "Wrapping up the day?"];

    return greetings[Math.floor(Math.random() * greetings.length)];
  };

  const greeting = getGreeting(new Date().getHours());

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

  const stockState = (item) => {
    const expiry = item?.expiryDate ? new Date(item.expiryDate) : null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (expiry && !Number.isNaN(expiry.getTime()) && expiry < today) {
      return {
        label: "Expired",
        tone: "bg-danger-surface text-danger",
      };
    }

    if (Number(item?.stockQty || 0) <= 0) {
      return {
        label: "Out of stock",
        tone: "bg-danger-surface text-danger",
      };
    }

    if (
      Number(item?.lowStockThreshold || 0) > 0 &&
      Number(item?.stockQty || 0) <= Number(item.lowStockThreshold)
    ) {
      return {
        label: "Low stock",
        tone: "bg-warning-surface text-warning-foreground",
      };
    }

    return {
      label: "Expiring soon",
      tone: "bg-info-surface text-info",
    };
  };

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

  const copyLink = async () => {
    if (!storefrontUrl) return;

    try {
      await navigator.clipboard.writeText(storefrontUrl);
      toast.success(isSalon ? "Salon link copied" : "Link copied");
    } catch (error) {
      console.error("Copy failed:", error);
      toast.error("Unable to copy link");
    }
  };

  /*
   * =========================================================
   * WHATSAPP SHARE
   * =========================================================
   */

  const shareWA = () => {
    if (!tenant || !storefrontUrl) return;

    const message = isSalon
      ? `✨ Looking for a fresh new look?

💇 ${tenant.name} is here to help you look and feel your best!

✂️ Explore our services
📅 Book your appointment online
❤️ Professional service, made for you

👉 Book now:
${storefrontUrl}

✨ Treat yourself today!`
      : `😋 Craving something delicious?

🍰 ${tenant.name} has got you covered!
Fresh, delicious & made to satisfy your cravings. ❤️

👉 Order now:
${storefrontUrl}

✨ Treat yourself today - you deserve it! 😍`;

    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <div className="w-full">
      {/* =====================================================
          WELCOME
      ====================================================== */}

      {showWelcome && (
        <Card className="relative mb-4 p-4 shadow-none">
          <button
            type="button"
            onClick={() => setShowWelcome(false)}
            className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Sparkles className="h-4 w-4" />
            </div>

            <div>
              <div className="text-sm font-bold">
                {isSalon
                  ? "Your salon is live! 🎉"
                  : "Your storefront is live! 🎉"}
              </div>

              <div className="text-xs text-muted-foreground">
                {isSalon
                  ? "Next steps: add your services, customize your salon, then share your booking link on Instagram, Google, or WhatsApp."
                  : "Next steps: add products, then share your link on Instagram bio / Google profile / WhatsApp status."}
              </div>

              <div className="mt-2.5 flex gap-1.5">
                <Link href="/business/products">
                  <Button size="sm" variant="secondary">
                    {labels.addFirst}
                  </Button>
                </Link>

                <Link href="/business/settings">
                  <Button size="sm" variant="secondary">
                    Customize branding
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Dialog open={showDemoNotice} onOpenChange={setShowDemoNotice}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Demo products &amp; categories added</DialogTitle>
            <DialogDescription>
              We’ve added up to 8 products and 2 categories as a demo so your
              dashboard isn’t empty. You can edit or remove them anytime.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            <div className="flex items-start gap-2">
              <Package className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Rename, reprice, or delete the demo products.</span>
            </div>
            <div className="flex items-start gap-2">
              <FolderTree className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Rearrange or remove the demo categories.</span>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowDemoNotice(false)}
            >
              Got it
            </Button>
            <Link
              href="/business/products"
              onClick={() => setShowDemoNotice(false)}
            >
              <Button type="button" variant="secondary">
                Edit demo products
              </Button>
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {dashboardError && (
        <Alert
          variant="danger"
          className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-danger text-danger-foreground">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div>
              <AlertTitle>Dashboard data is not loading</AlertTitle>
              <AlertDescription>{dashboardError}</AlertDescription>
            </div>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Retry
          </Button>
        </Alert>
      )}

      {/* =====================================================
          HEADER
      ====================================================== */}

      <Card className="mb-3 p-3 shadow-none">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                {todayLabel}
              </span>

              {tenant && (
                <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {businessStatusLabel}
                </span>
              )}

              {overview.lastOrderAt && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Last order {formatShortDate(overview.lastOrderAt)}
                </span>
              )}
            </div>

            <h1 className="mt-1 text-base font-bold tracking-tight text-foreground sm:text-lg">
              {greeting}
              {firstName ? `, ${firstName}` : ""}
            </h1>

            <p className="mt-0.5 max-w-2xl text-[10px] leading-snug text-muted-foreground">
              {dashboardLoading ? (
                "Loading your business numbers..."
              ) : (
                <>
                  {tenant?.name ? `${toDisplayName(tenant.name)} · ` : ""}
                  {overview.openOrders > 0
                    ? `${overview.openOrders} ${labels.openRecords.toLowerCase()} need attention`
                    : "Everything is up to date"}
                  {overview.unpaidOrders > 0
                    ? ` · ${inr(overview.unpaidAmount)} pending`
                    : ""}
                </>
              )}
            </p>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tenant && storefrontUrl && (
                <Button
                  variant="primary"
                  size="sm"
                  className="order-first w-full sm:w-auto"
                  onClick={openStorefront}
                  aria-label={`Open ${storefrontLinkLabel}`}
                >
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{storefrontLinkLabel}</span>
                </Button>
              )}

              {canViewOrders && (
                <Link
                  href={withReturnTo("/business/orders?view=pos", "/business")}
                  className="flex-1 sm:flex-none"
                >
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
                    New {isSalon ? "appointment" : "order"}
                  </Button>
                </Link>
              )}

              {can("products") && (
                <Link href="/business/products" className="flex-1 sm:flex-none">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    <PackagePlus className="mr-1.5 h-3.5 w-3.5" />
                    {labels.addFirst}
                  </Button>
                </Link>
              )}

              {canViewCustomers && (
                <Link href="/business/customers" className="hidden sm:block">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    <Users className="mr-1.5 h-3.5 w-3.5" />
                    Customers
                  </Button>
                </Link>
              )}

              {canViewInventory && (
                <Link href="/business/inventory" className="hidden sm:block">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    <Boxes className="mr-1.5 h-3.5 w-3.5" />
                    Inventory
                  </Button>
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap lg:max-w-[320px] lg:justify-end">
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setShowGoogleReview(true)}
            >
              <Star className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
              Google reviews
            </Button>

            {canManageFeatures && (
              <Link href="/business/features" className="block">
                {planIsExpired ? (
                  <Button
                    size="sm"
                    variant="danger"
                    className="w-full sm:w-auto"
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Renew plan
                  </Button>
                ) : planIsFree ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full sm:w-auto"
                  >
                    <Crown className="mr-1.5 h-3.5 w-3.5" />
                    Browse features
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full sm:w-auto"
                  >
                    <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                    Manage features
                  </Button>
                )}
              </Link>
            )}
          </div>
        </div>
      </Card>

      {/* =====================================================
          PLAN EXPIRED NOTICE
      ====================================================== */}

      {planIsExpired && !hideExpiredBanner && (
        <Alert variant="danger" className="mb-4">
          <button
            type="button"
            onClick={() => setHideExpiredBanner(true)}
            className="absolute right-3 top-3 text-danger hover:opacity-80"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-danger text-danger-foreground">
              <AlertTriangle className="h-4 w-4" />
            </span>

            <div className="min-w-0">
              <AlertTitle>Your plan has expired</AlertTitle>

              <AlertDescription>
                Your {plan.planName || "paid"} plan expired
                {plan.expiresAt
                  ? ` on ${new Date(plan.expiresAt).toLocaleString()}`
                  : ""}
                .{" "}
                {canManageFeatures
                  ? "Renew now to keep your storefront and all features active."
                  : "Ask the account owner to renew it."}
              </AlertDescription>

              {canManageFeatures && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Link href="/business/features">
                    <Button size="sm" variant="danger">
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Renew Plan
                    </Button>
                  </Link>

                  <Link href="/business/features">
                    <Button size="sm" variant="secondary">
                      View plans
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </Alert>
      )}
      {/* GOOGLE REVIEW QR POPUP */}
      {showGoogleReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowGoogleReview(false)}
        >
          <div
            className="relative max-h-[95vh] w-full max-w-md overflow-auto rounded-2xl bg-card p-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close */}
            <button
              type="button"
              onClick={() => setShowGoogleReview(false)}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Header */}
            <div className="mb-3 pr-10">
              <h2 className="text-lg font-bold">Get More Google Reviews</h2>

              <p className="text-sm text-muted-foreground">
                Enter your Google review link to create a QR code for customers.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="google-review-url"
                className="text-sm font-medium"
              >
                Google review link
              </label>
              <Input
                id="google-review-url"
                type="url"
                value={googleReviewUrl}
                onChange={(event) => setGoogleReviewUrl(event.target.value)}
                placeholder="https://maps.app.goo.gl/..."
              />
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => {
                  try {
                    const url = new URL(googleReviewUrl.trim());

                    if (!/^https?:$/.test(url.protocol)) {
                      throw new Error("Invalid review URL");
                    }

                    setGeneratedGoogleReviewUrl(url.toString());
                  } catch {
                    toast.error("Enter a valid Google review link");
                  }
                }}
              >
                Generate review QR
              </Button>
            </div>

            {generatedGoogleReviewUrl && (
              <div className="mt-4">
                <DownloadMenuQR
                  storefrontUrl={generatedGoogleReviewUrl}
                  tenant={tenant}
                  purpose="review"
                />
              </div>
            )}

            {/* Bottom info */}
            <div className="mt-4 rounded-xl bg-muted p-3 text-center">
              <p className="text-xs text-muted-foreground">
                Place this QR code at your counter, reception, billing desk, or
                share it with customers.
              </p>
            </div>

            <Button
              className="mt-3 w-full"
              variant="secondary"
              onClick={() => setShowGoogleReview(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {/* =====================================================
          STATS
      ====================================================== */}

      <Card className="mb-3 w-full rounded-xl p-2.5 shadow-none sm:p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-bold leading-4 text-neutral-700 sm:text-xs">
              Overview • {revenuePeriodLabel}
            </div>
            <div className="truncate text-[9px] leading-4 text-muted-foreground sm:text-[10px]">
              {revenueComparison
                ? `vs ${revenueComparison.label}`
                : `${stats.orders} total ${labels.secondStat.toLowerCase()}`}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-muted/40 p-0.5">
            {revenuePeriods.map((period) => (
              <button
                key={period.key}
                type="button"
                onClick={() => setRevenuePeriod(period.key)}
                className={`rounded-md px-2 py-1 text-[9px] font-semibold transition-colors sm:px-2.5 sm:text-[10px] ${
                  revenuePeriod === period.key
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`mt-2 grid gap-1.5 sm:gap-2 ${
            revenueMetrics.length === 2 ? "grid-cols-2" : "grid-cols-3"
          }`}
        >
          {revenueMetrics.map(({ key, icon: Icon, label, value, delta }) => (
            <div
              key={key}
              className="min-w-0 rounded-lg border bg-muted/20 px-2 py-1.5 sm:px-2.5 sm:py-2"
            >
              <div className="flex items-center gap-1 text-[9px] font-medium leading-4 text-muted-foreground sm:text-[10px]">
                <Icon className="h-3 w-3 shrink-0" />
                <span className="truncate">{label}</span>
              </div>

              <div className="mt-0.5 truncate text-[11px] font-bold leading-5 text-foreground sm:text-sm">
                {value}
              </div>

              {delta === null ? (
                <div className="mt-0.5 text-[9px] leading-4 text-muted-foreground sm:text-[10px]">
                  —
                </div>
              ) : (
                <span
                  className={`mt-0.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${
                    delta >= 0
                      ? "bg-success-surface text-success"
                      : "bg-danger-surface text-danger"
                  }`}
                >
                  {delta >= 0 ? (
                    <TrendingUp className="h-2.5 w-2.5" />
                  ) : (
                    <TrendingDown className="h-2.5 w-2.5" />
                  )}
                  {Math.abs(delta).toFixed(0)}%
                </span>
              )}
            </div>
          ))}
        </div>
      </Card>

      {showCatalogueCard && (
        <Card className="mb-3 flex flex-col rounded-2xl p-3 shadow-none sm:p-3.5">
          <h3 className="text-sm font-bold">
            Catalogue &amp; business details
          </h3>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {snapshotRows.map((row) => {
              const Icon = row.icon;

              return (
                <Link
                  key={row.key}
                  href={row.href}
                  className="group flex min-h-[60px] items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 transition hover:bg-muted/50 sm:min-h-[68px] sm:gap-3 sm:px-3 sm:py-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-background sm:h-9 sm:w-9">
                    <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>

                  <span className="flex min-w-0 flex-1 flex-col justify-center">
                    <span className="block truncate text-[10px] font-medium leading-4 text-muted-foreground sm:text-[11px]">
                      {row.label}
                    </span>
                    <span className="mt-0.5 block text-[13px] font-bold leading-5 text-foreground sm:text-sm">
                      {row.value}
                    </span>
                  </span>

                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition group-hover:text-foreground" />
                </Link>
              );
            })}
          </div>

          {showCustomersSnapshot && (
            <div className="mt-2.5 border-t pt-2.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Customers
              </h4>

              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <Link
                  href="/business/customers"
                  className="group flex items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 transition hover:bg-muted/50"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-background">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] font-medium text-muted-foreground sm:text-[11px]">
                      Total customers
                    </span>
                    <span className="mt-0.5 block text-[13px] font-bold text-foreground sm:text-sm">
                      {overview.totalCustomers}
                    </span>
                  </span>
                </Link>

                <Link
                  href="/business/customers"
                  className="group flex items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 transition hover:bg-muted/50"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-background">
                    <UserPlus className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] font-medium text-muted-foreground sm:text-[11px]">
                      New customers
                    </span>
                    <span className="mt-0.5 block text-[13px] font-bold text-foreground sm:text-sm">
                      {overview.newCustomers}
                    </span>
                  </span>
                </Link>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* =====================================================
          NEEDS ATTENTION
      ====================================================== */}

      {showAttentionCard && (
        <Card className="mb-3 rounded-lg p-2.5 shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold">
                <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Needs your attention</span>
              </h3>

              <p className="mt-0.5 text-[10px] text-muted-foreground">
                The few things worth checking first - without opening every
                page.
              </p>
            </div>

            {overview.unreadNotifications > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                <Bell className="h-3 w-3" />
                {overview.unreadNotifications} new notification
                {overview.unreadNotifications === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {attentionItems.length === 0 ? (
            <div className="mt-2.5 flex items-center gap-2.5 rounded-lg border p-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>

              <div>
                <p className="text-xs font-semibold text-foreground">
                  {hasAnyActivity ? "All caught up" : "Ready when you are"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {hasAnyActivity
                    ? "No open orders, unpaid bills, stock alerts or pending requests right now."
                    : "Add your first product or service, then share your storefront link to start receiving orders."}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 xl:grid-cols-4 sm:gap-2.5">
              {attentionItems.map((item) => {
                const Icon = item.icon;

                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="group flex min-h-[68px] items-center gap-2.5 rounded-xl border px-2.5 py-2.5 transition-colors hover:bg-muted/40 sm:min-h-[84px] sm:gap-3 sm:px-3 sm:py-3"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground sm:h-10 sm:w-10">
                      <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                    </span>

                    <span className="flex min-w-0 flex-1 flex-col justify-center">
                      <span className="inline-flex min-w-0 items-center text-[10px] font-medium leading-4 text-muted-foreground sm:text-[11px]">
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="mt-0.5 text-base font-bold leading-5 sm:text-lg">
                        {item.count}
                      </span>
                      <span className="mt-0.5 truncate text-[10px] leading-4 text-muted-foreground sm:text-[11px]">
                        {item.hint}
                      </span>
                    </span>

                    <ArrowRight className="h-3.5 w-3.5 shrink-0 self-center text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* =====================================================
          QR / UPCOMING
      ====================================================== */}

      <div className="mb-4 grid gap-3 lg:grid-cols-12">
        {tenant && (
          <Card className="order-1 flex h-full flex-col overflow-hidden rounded-2xl p-3 shadow-none sm:p-3.5 lg:col-span-6">
            <div className="flex flex-1 items-start gap-2.5 sm:gap-4">
              <div className="w-[136px] shrink-0 sm:w-[280px] lg:w-[300px] xl:w-[320px]">
                <DownloadMenuQR storefrontUrl={storefrontUrl} tenant={tenant} />
              </div>

              <div className="flex min-w-0 flex-1 flex-col">
                <h3 className="flex items-center gap-1.5 text-[13px] font-bold sm:text-sm">
                  <Share2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{labels.shareTitle}</span>
                </h3>

                <p className="mt-1 hidden text-[11px] leading-snug text-muted-foreground sm:block">
                  {labels.shareDescription}
                </p>

                <div className="mt-1.5 break-all rounded-md border bg-muted px-1.5 py-1 font-mono text-[9px] leading-snug sm:mt-2 sm:px-2 sm:py-1.5 sm:text-[10px]">
                  {storefrontUrl}
                </div>

                <div className="mt-1.5 flex flex-wrap gap-1 sm:mt-2 sm:gap-1.5">
                  <Button
                    size="sm"
                    onClick={copyLink}
                    variant="secondary"
                    aria-label="Copy business link"
                    className="h-8 w-8 shrink-0 px-0 sm:w-auto sm:px-3"
                  >
                    <Copy className="h-3.5 w-3.5 sm:mr-1" />
                    <span className="hidden sm:inline">Copy link</span>
                  </Button>

                  <Button
                    size="sm"
                    onClick={shareWA}
                    className="bg-whatsapp px-1 text-whatsapp-foreground hover:bg-whatsapp/90 sm:px-3"
                  >
                    <MessageCircle className="mr-1 h-3.5 w-3.5" />
                    WhatsApp
                  </Button>
                </div>

                <p className="mt-2 hidden text-[10px] leading-snug text-muted-foreground sm:block">
                  {labels.qrDescription}
                </p>
              </div>
            </div>
          </Card>
        )}

        {showScheduleCard && (
          <Card className="rounded-2xl p-3 shadow-none sm:p-3.5 lg:col-span-12">
            <div className="mb-2.5 flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  <span>{scheduleLabel}</span>
                </h3>

                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {scheduleSubtitle}
                </p>
              </div>

              {canViewOrders && (
                <Link
                  href={scheduleHref}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {scheduleRecords.length === 0 ? (
              <div className="flex items-start gap-3 rounded-xl border border-dashed px-3 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <CalendarPlus className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">
                    No open {isSalon ? "appointments" : "bookings"} or orders
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    Uncompleted bookings and orders will appear here
                    automatically.
                  </p>
                </div>

                {canViewOrders && (
                  <Link
                    href={withReturnTo(
                      "/business/orders?view=pos",
                      "/business",
                    )}
                    className="shrink-0"
                  >
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-8 px-2.5 text-[11px]"
                    >
                      <CalendarPlus className="mr-1 h-3.5 w-3.5" />
                      Add
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {scheduleRecords.slice(0, 4).map((record) => {
                  const recordTime = record.scheduledAt || record.createdAt;
                  const slot = recordTime ? new Date(recordTime) : null;
                  const hasSlot = slot && !Number.isNaN(slot.getTime());

                  return (
                    <Link
                      key={record.id}
                      href={withReturnTo(
                        `/business/orders?view=pos&orderId=${encodeURIComponent(record.id)}`,
                        "/business",
                      )}
                      className="flex min-w-0 items-center gap-2.5 rounded-lg border p-2.5 transition-colors hover:bg-muted/40"
                    >
                      <span className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-md bg-muted text-foreground">
                        <span className="text-xs font-bold leading-none">
                          {hasSlot
                            ? slot.toLocaleDateString("en-IN", {
                                day: "numeric",
                              })
                            : "--"}
                        </span>
                        <span className="text-[8px] font-semibold uppercase">
                          {hasSlot
                            ? slot.toLocaleDateString("en-IN", {
                                month: "short",
                              })
                            : ""}
                        </span>
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold">
                          {record.customer?.name || "Customer"}
                        </span>

                        <span className="flex items-center gap-1 text-[10px] font-medium text-foreground">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {formatSlot(recordTime)}
                          </span>
                        </span>

                        <span className="block truncate text-[10px] text-muted-foreground">
                          {itemSummary(record.items) ||
                            record.mode ||
                            (isSalon ? "Appointment" : "Booking")}
                        </span>
                      </span>

                      <span className="shrink-0 text-right">
                        <span className="block text-[11px] font-bold">
                          {inr(record.total)}
                        </span>

                        <span className="mt-0.5 inline-flex rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium capitalize text-muted-foreground">
                          {String(record.status || "").replace("_", " ")}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>
        )}
      </div>

      {/* =====================================================
          INVENTORY ALERTS
      ====================================================== */}

      {canViewInventory && inventoryAlertCount > 0 && (
        <Card className="mb-4 rounded-xl p-4 shadow-none">
          <div className="mb-2.5 flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Boxes className="h-4 w-4 text-danger" />
                <span>Inventory alerts</span>
              </h3>

              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {inventoryAlerts?.expired > 0
                  ? `${inventoryAlerts.expired} expired`
                  : ""}
                {inventoryAlerts?.expired > 0 &&
                inventoryAlerts?.expiringSoon > 0
                  ? " · "
                  : ""}
                {inventoryAlerts?.expiringSoon > 0
                  ? `${inventoryAlerts.expiringSoon} expiring in 7 days`
                  : ""}
                {(inventoryAlerts?.expired > 0 ||
                  inventoryAlerts?.expiringSoon > 0) &&
                inventoryAlerts?.low > 0
                  ? " · "
                  : ""}
                {inventoryAlerts?.low > 0
                  ? `${inventoryAlerts.low} low or out of stock`
                  : ""}
              </p>
            </div>

            <Link
              href="/business/inventory"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {lowStock.map((item) => {
              const state = stockState(item);

              return (
                <Link
                  key={`${item.name}-${item.expiryDate || "no-expiry"}`}
                  href="/business/inventory"
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5 transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">
                      {item.name}
                    </div>

                    <div className="text-[10px] text-muted-foreground">
                      Stock: {Number(item.stockQty || 0)}
                      {item.expiryDate
                        ? ` · Expires ${new Date(item.expiryDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                        : ""}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${state.tone}`}
                  >
                    {state.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </Card>
      )}

      {/* =====================================================
          TREND
      ====================================================== */}

      {(analytics?.days?.length || 0) > 0 && stats.orders > 0 && (
        <div className="mb-4">
          <DashboardCharts
            analytics={analytics}
            hasOrders={stats.orders > 0}
            isSalon={isSalon}
            type="trend"
          />
        </div>
      )}

      {/* =====================================================
          BOTTOM SECTION
      ====================================================== */}

      {((analytics?.top?.length || 0) > 0 || recent.length > 0) && (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {/* TOP PRODUCTS / SERVICES */}

          <DashboardCharts analytics={analytics} isSalon={isSalon} type="top" />

          {/* RECENT ORDERS / APPOINTMENTS */}

          {recent.length > 0 && (
            <Card className="rounded-xl p-4 shadow-none">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{labels.recentTitle}</h3>

                {canViewOrders && (
                  <Link
                    href="/business/orders"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    View all
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>

              {recent.length === 0 ? (
                <p className="rounded-md bg-muted px-3 py-4 text-center text-[11px] text-muted-foreground">
                  {labels.noRecent}
                </p>
              ) : (
                <div className="divide-y">
                  {recent.slice(0, 4).map((o) => (
                    <Link
                      key={o.id}
                      href={withReturnTo(
                        `/business/orders?view=pos&orderId=${encodeURIComponent(o.id)}`,
                        "/business",
                      )}
                      className="block"
                    >
                      <div className="flex items-center justify-between gap-2 py-2 transition hover:bg-muted/50">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">
                            {o.customer?.name || "Unknown customer"}{" "}
                            <span className="font-normal text-muted-foreground">
                              #{o.id?.slice(0, 6).toUpperCase()}
                            </span>
                          </div>

                          <div className="truncate text-[10px] text-muted-foreground">
                            {itemSummary(o.items) ||
                              (isSalon
                                ? o.service || o.mode || "Appointment"
                                : o.mode || "Order")}
                            {o.createdAt
                              ? ` · ${formatShortDate(o.createdAt)}`
                              : ""}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="text-[11px] font-bold">
                            {inr(o.total)}
                          </div>

                          <span className="inline-flex rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium capitalize text-muted-foreground">
                            {String(o.status || o.mode || "order").replace(
                              "_",
                              " ",
                            )}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
