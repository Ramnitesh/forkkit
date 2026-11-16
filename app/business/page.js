"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getTenantUrl } from "@/lib/navigation";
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
  Megaphone,
  Star,
  AlertTriangle,
  RotateCcw,
  Settings2,
} from "lucide-react";
import { useTenantStore } from "@/lib/tenant-store";

const DownloadMenuQR = dynamic(
  () => import("@/components/ui/download-menu-qr"),
  {
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-lg bg-neutral-100" />,
  },
);

const DashboardCharts = dynamic(
  () => import("@/components/business/dashboard-charts"),
  {
    ssr: false,
    loading: () => <div className="h-56 rounded-lg bg-neutral-50" />,
  },
);

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function BusinessDashboard() {
  const params = useSearchParams();

  const [stats, setStats] = useState({
    products: 0,
    orders: 0,
    revenue: { today: 0, week: 0, all: 0 },
    categories: 0,
  });

  const [recent, setRecent] = useState([]);
  const [analytics, setAnalytics] = useState({
    days: [],
    top: [],
  });

  const [tenant, setTenant] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [revenuePeriod, setRevenuePeriod] = useState("today");
  const [hideExpiredBanner, setHideExpiredBanner] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showGoogleReview, setShowGoogleReview] = useState(false);
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [generatedGoogleReviewUrl, setGeneratedGoogleReviewUrl] = useState("");

  useEffect(() => {
    if (params && params.get("welcome")) {
      setShowWelcome(true);
    }

    const t = localStorage.getItem("indocia-token");

    fetch("/api/business/dashboard", {
      headers: {
        Authorization: `Bearer ${t}`,
      },
    })
      .then((response) => response.json())
      .then((dashboard) => {
        setStats(
          dashboard.stats || {
            products: 0,
            orders: 0,
            revenue: { today: 0, week: 0, all: 0 },
            categories: 0,
          },
        );

        setRecent(dashboard.recentOrders || []);

        setAnalytics(
          dashboard.analytics || {
            days: [],
            top: [],
          },
        );

        setTenant(dashboard.tenant || null);

        /*
         * The dashboard delivers the server-derived catalog entitlement
         * (resolved from active features). The old plan/subscription
         * payload was removed in the feature-entitlements migration.
         */
        const entitlement =
          dashboard.entitlements?.catalogEntitlement || null;

        setSubscription({
          catalogEntitlement: entitlement,
          storefrontPro: entitlement
            ? entitlement.tier !== "free"
            : undefined,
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
      });
  }, [params]);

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

    shareTitle: isSalon ? "Share your salon" : "Share your storefront",

    shareDescription: isSalon
      ? "Add your salon link to Instagram bio, Google profile, WhatsApp, or share it directly with customers."
      : "Add to Instagram bio, Google profile, or share directly with customers.",

    qrDescription: isSalon
      ? "Print this QR for your salon counter"
      : "Print this QR for your shop counter",

    openStorefront: isSalon ? "Open salon" : "Open storefront",
  };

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
    { key: "all", label: "All time" },
  ];

  const revenueValue = inr(revenueByPeriod(revenuePeriod));

  const Stat = ({ icon: Icon, label, value, color }) => (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg ${color}`}
        >
          <Icon className="h-5 w-5 text-white" />
        </div>

        <div>
          <div className="text-xs text-muted-foreground">{label}</div>

          <div className="text-2xl font-bold">{value}</div>
        </div>
      </div>
    </Card>
  );

  const storefrontUrl = tenant ? getTenantUrl(tenant.slug, "/") : "";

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
    <div>
      {/* =====================================================
          WELCOME
      ====================================================== */}

      {showWelcome && (
        <Card className="relative mb-6 border-orange-200 bg-gradient-to-r from-orange-50 to-rose-50 p-5">
          <button
            type="button"
            onClick={() => setShowWelcome(false)}
            className="absolute right-3 top-3 text-neutral-400 hover:text-neutral-700"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-rose-500 text-white">
              <Sparkles className="h-5 w-5" />
            </div>

            <div>
              <div className="text-lg font-bold">
                {isSalon
                  ? "Your salon is live! 🎉"
                  : "Your storefront is live! 🎉"}
              </div>

              <div className="text-sm text-muted-foreground">
                {isSalon
                  ? "Next steps: add your services, customize your salon, then share your booking link on Instagram, Google, or WhatsApp."
                  : "Next steps: add products, then share your link on Instagram bio / Google profile / WhatsApp status."}
              </div>

              <div className="mt-3 flex gap-2">
                <Link href="/business/products">
                  <Button
                    size="sm"
                    className="bg-gradient-to-r from-orange-500 to-rose-500"
                  >
                    {labels.addFirst}
                  </Button>
                </Link>

                <Link href="/business/settings">
                  <Button size="sm" variant="outline">
                    Customize branding
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {tenant?.name && `Welcome back, ${tenant.name}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setShowGoogleReview(true)}>
            <Star className="mr-2 h-4 w-4 fill-yellow-400 text-yellow-500" />
            Google Reviews
          </Button>
          <Link href="/business/marketing">
            <Button variant="outline">
              <Megaphone className="mr-2 h-4 w-4" />
              Create Advertisement
            </Button>
          </Link>

          <Link href="/business/features">
            {planIsExpired ? (
              <Button className="bg-gradient-to-r from-red-500 to-orange-500">
                <RotateCcw className="mr-2 h-4 w-4" />
                Renew Plan
              </Button>
            ) : planIsFree ? (
              <Button className="bg-gradient-to-r from-orange-500 to-rose-500">
                <Crown className="mr-2 h-4 w-4" />
                Browse features
              </Button>
            ) : (
              <Button variant="outline">
                <Settings2 className="mr-2 h-4 w-4" />
                Manage features
              </Button>
            )}
          </Link>
        </div>
      </div>

      {/* =====================================================
          PLAN EXPIRED NOTICE
      ====================================================== */}

      {planIsExpired && !hideExpiredBanner && (
        <Card className="relative mb-6 border-red-200 bg-red-50 p-5">
          <button
            type="button"
            onClick={() => setHideExpiredBanner(true)}
            className="absolute right-3 top-3 text-red-400 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500 text-white">
              <AlertTriangle className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <div className="text-lg font-bold text-red-900">
                Your plan has expired
              </div>

              <p className="mt-1 text-sm text-red-700">
                Your {plan.planName || "paid"} plan expired
                {plan.expiresAt
                  ? ` on ${new Date(plan.expiresAt).toLocaleString()}`
                  : ""}
                . Renew now to keep your storefront and all features active.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/business/features">
                  <Button size="sm" className="bg-red-600 hover:bg-red-700">
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Renew Plan
                  </Button>
                </Link>

                <Link href="/business/features">
                  <Button size="sm" variant="outline">
                    View plans
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </Card>
      )}
      {/* GOOGLE REVIEW QR POPUP */}
      {showGoogleReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowGoogleReview(false)}
        >
          <div
            className="relative max-h-[95vh] w-full max-w-md overflow-auto rounded-3xl bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close */}
            <button
              type="button"
              onClick={() => setShowGoogleReview(false)}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-neutral-500 shadow hover:text-neutral-900"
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
            <div className="mt-4 rounded-xl bg-neutral-50 p-3 text-center">
              <p className="text-xs text-muted-foreground">
                Place this QR code at your counter, reception, billing desk, or
                share it with customers.
              </p>
            </div>

            <Button
              className="mt-3 w-full"
              variant="outline"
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

      <div className="mb-6 grid gap-4 md:grid-cols-4">
        <Stat
          icon={Package}
          label={labels.firstStat}
          value={stats.products}
          color="bg-blue-500"
        />

        <Stat
          icon={ClipboardList}
          label={labels.secondStat}
          value={stats.orders}
          color="bg-orange-500"
        />

        <Card className="p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-500">
              <IndianRupee className="h-5 w-5 text-white" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">Revenue</div>
              <div className="text-2xl font-bold">{revenueValue}</div>
            </div>
          </div>

          <div className="mt-3 flex gap-1 rounded-lg bg-muted/60 p-1">
            {revenuePeriods.map((period) => (
              <button
                key={period.key}
                type="button"
                onClick={() => setRevenuePeriod(period.key)}
                className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                  revenuePeriod === period.key
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>
        </Card>

        <Stat
          icon={Users}
          label={labels.fourthStat}
          value={stats.categories}
          color="bg-rose-500"
        />
      </div>

      {/* =====================================================
          SHARE + TREND
      ====================================================== */}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h3 className="flex items-center gap-2 font-bold">
            <Share2 className="h-4 w-4" />

            {labels.shareTitle}
          </h3>

          <p className="mt-1 text-xs text-muted-foreground">
            {labels.shareDescription}
          </p>

          {tenant && (
            <div className="mt-4 space-y-3">
              {/* URL */}

              <div className="break-all rounded-lg border bg-neutral-50 p-3 font-mono text-xs">
                {storefrontUrl}
              </div>

              {/* ACTIONS */}

              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={copyLink}
                  variant="outline"
                  className="flex-1"
                >
                  <Copy className="mr-1 h-3.5 w-3.5" />
                  Copy link
                </Button>

                <Button
                  size="sm"
                  onClick={shareWA}
                  className="flex-1 bg-green-500 hover:bg-green-600"
                >
                  <MessageCircle className="mr-1 h-3.5 w-3.5" />
                  WhatsApp
                </Button>
              </div>

              {/* OPEN STOREFRONT */}

              <Link
                href={getTenantUrl(tenant.slug, "/")}
                target="_blank"
                className="block"
              >
                <Button size="sm" variant="ghost" className="w-full">
                  <ExternalLink className="mr-1 h-3.5 w-3.5" />

                  {labels.openStorefront}
                </Button>
              </Link>

              {/* QR */}

              <div className="flex justify-center pt-2">
                <DownloadMenuQR storefrontUrl={storefrontUrl} tenant={tenant} />
              </div>

              <p className="text-center text-xs text-muted-foreground">
                {labels.qrDescription}
              </p>
            </div>
          )}
        </Card>

        <DashboardCharts
          analytics={analytics}
          hasOrders={stats.orders > 0}
          type="trend"
        />
      </div>

      {/* =====================================================
          BOTTOM SECTION
      ====================================================== */}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* TOP PRODUCTS / SERVICES */}

        <DashboardCharts analytics={analytics} type="top" />

        {/* RECENT ORDERS / APPOINTMENTS */}

        <Card className="p-5">
          <h3 className="mb-4 font-bold">{labels.recentTitle}</h3>

          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">{labels.noRecent}</p>
          ) : (
            <div className="space-y-2">
              {recent.map((o) => (
                <Link
                  key={o.id}
                  href={`/business/orders?view=pos&orderId=${encodeURIComponent(o.id)}`}
                  className="block"
                >
                  <div className="flex items-center justify-between rounded-lg border-b py-3 px-2 transition hover:bg-muted/50 last:border-0">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">
                        #{o.id?.slice(0, 8).toUpperCase()}{" "}
                        <span className="text-xs text-muted-foreground">
                          · {o.customer?.phone}
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground">
                        {o.customer?.name || "Unknown customer"}
                      </div>

                      <div className="text-xs text-muted-foreground">
                        {o.createdAt
                          ? new Date(o.createdAt).toLocaleString()
                          : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div>
                        <div className="text-right text-sm font-bold">
                          {inr(o.total)}
                        </div>

                        <div className="text-right text-xs text-muted-foreground capitalize">
                          {isSalon
                            ? o.service || o.mode || "Appointment"
                            : o.mode || "Order"}
                        </div>
                      </div>

                      <ExternalLink className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
