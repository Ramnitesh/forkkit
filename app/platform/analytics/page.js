"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

import {
  Eye,
  Users,
  Store,
  LogIn,
  UserPlus,
  ArrowLeft,
  Search,
  Globe,
} from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import { platformApi } from "@/components/platform/ui/platformApi";
import TenantActivityFeed from "@/components/platform/ui/TenantActivityFeed";
import StoreSlugLink from "@/components/ui/store-slug-link";

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
];

const TEMPLATE_LABELS = {
  restaurant: "Restaurant",
  cafe: "Café",
  bakery: "Bakery",
  salon: "Salon",
  spa: "Spa",
  tiffin: "Tiffin",
  cloud_kitchen: "Cloud Kitchen",
  fresh_market: "Fresh Market",
  other: "Other",
};

function templateLabel(value) {
  return TEMPLATE_LABELS[value] || value || "Other";
}

const RECENT_LABELS = {
  login: "Signed in",
  page_view: "Viewed a page",
  plan_chooser_open: "Opened the plan chooser",
  feature_manage_open: "Opened feature settings",
  payment_submitted: "Submitted a plan payment",
  feature_requested: "Requested a feature",
  feature_deactivated: "Turned off a feature",
  free_plan_activated: "Activated the free plan",
};

function shortDate(value) {
  try {
    return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return value;
  }
}

function formatLastActivity(value) {
  if (!value) return "Never";

  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return String(value).slice(0, 10);
  }
}

function shortVisitorId(id) {
  if (!id) return "-";

  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

function maskIp(ip) {
  if (!ip) return null;

  const dots = String(ip).split(".");

  if (dots.length === 4) return `${dots[0]}.${dots[1]}.${dots[2]}.x`;

  return ip.length > 12 ? `${ip.slice(0, 12)}…` : ip;
}

function referrerHost(referrer) {
  try {
    return new URL(referrer).hostname.replace(/^www\./, "");
  } catch {
    return referrer;
  }
}

function Kpi({ icon: Icon, label, value, accent }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Icon className={`h-3.5 w-3.5 ${accent || "text-slate-400"}`} />

        <span>{label}</span>
      </div>

      <div className="mt-2 text-2xl font-bold text-slate-900">
        {Number(value || 0).toLocaleString("en-IN")}
      </div>
    </div>
  );
}

export default function PlatformAnalyticsPage() {
  const [tab, setTab] = useState("traffic");

  const [days, setDays] = useState(14);

  const [traffic, setTraffic] = useState(null);

  const [trafficView, setTrafficView] = useState("overview");

  const [visitors, setVisitors] = useState([]);

  const [visitorTotal, setVisitorTotal] = useState(0);

  const [visitorOffset, setVisitorOffset] = useState(0);

  const [visitorQuery, setVisitorQuery] = useState("");

  const [visitorTerm, setVisitorTerm] = useState("");

  const [visitorLoading, setVisitorLoading] = useState(false);

  const [selectedVisitor, setSelectedVisitor] = useState(null);

  const [visitorViews, setVisitorViews] = useState([]);

  const [visitorViewsTotal, setVisitorViewsTotal] = useState(0);

  const [visitorViewsOffset, setVisitorViewsOffset] = useState(0);

  const [visitorViewsLoading, setVisitorViewsLoading] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");

  const [tenants, setTenants] = useState([]);

  const [recent, setRecent] = useState([]);

  const [selectedTenant, setSelectedTenant] = useState(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadTraffic = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");

      try {
        const result = await platformApi("analytics-traffic", {
          query: { days },
        });

        setTraffic(result);
      } catch (err) {
        console.error("Traffic load error:", err);

        setError(err?.message || "Unable to load traffic analytics.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [days],
  );

  const loadTenants = useCallback(async (term) => {
    try {
      const result = await platformApi("analytics-tenants", {
        query: { query: term || undefined, limit: 100 },
      });

      setTenants(result.tenants || []);
    } catch (err) {
      console.error("Tenant activity load error:", err);

      setError(err?.message || "Unable to load tenant activity.");
    }
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const result = await platformApi("analytics-recent", {
        query: { limit: 12 },
      });

      setRecent(result.entries || []);
    } catch (err) {
      console.error("Recent activity load error:", err);
    }
  }, []);

  const loadVisitors = useCallback(
    async (term, useOffset) => {
      setVisitorLoading(true);

      try {
        const result = await platformApi("analytics-visitors", {
          query: {
            days,
            query: term || undefined,
            limit: 50,
            offset: useOffset || 0,
          },
        });

        setVisitors((prev) =>
          useOffset
            ? [...prev, ...(result.visitors || [])]
            : result.visitors || [],
        );

        setVisitorTotal(Number(result.total || 0));

        setVisitorOffset(Number(useOffset || 0));
      } catch (err) {
        console.error("Visitors load error:", err);

        setError(err?.message || "Unable to load visitors.");
      } finally {
        setVisitorLoading(false);
      }
    },
    [days],
  );

  const loadVisitorViews = useCallback(async (visitorId, useOffset) => {
    setVisitorViewsLoading(true);

    try {
      const result = await platformApi("analytics-visitor-views", {
        query: {
          visitorId,
          limit: 50,
          offset: useOffset || 0,
        },
      });

      setVisitorViews((prev) =>
        useOffset
          ? [...prev, ...(result.entries || [])]
          : result.entries || [],
      );

      setVisitorViewsTotal(Number(result.total || 0));

      setVisitorViewsOffset(Number(useOffset || 0));
    } catch (err) {
      console.error("Visitor views load error:", err);
    } finally {
      setVisitorViewsLoading(false);
    }
  }, []);

  const didMount = useRef(false);

  useEffect(() => {
    if (tab === "traffic") {
      loadTraffic();
    } else {
      loadTenants(searchTerm);

      loadRecent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (didMount.current && tab === "traffic") {
      if (trafficView === "visitors") {
        loadVisitors(visitorTerm, 0);
      } else {
        loadTraffic();
      }
    } else {
      didMount.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  useEffect(() => {
    if (tab === "traffic" && trafficView === "visitors") {
      loadVisitors(visitorTerm, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trafficView]);

  const handleSearch = () => {
    setSelectedTenant(null);

    loadTenants(searchTerm);
  };

  const handleTrafficViewChange = (view) => {
    setTrafficView(view);

    setSelectedVisitor(null);

    setVisitorViews([]);

    if (view === "overview") loadTraffic(false);
  };

  const handleVisitorSearch = () => {
    setSelectedVisitor(null);

    setVisitorViews([]);

    setVisitorTerm(visitorQuery.trim());

    loadVisitors(visitorQuery.trim(), 0);
  };

  const openVisitor = (visitor) => {
    setSelectedVisitor(visitor);

    setVisitorViews([]);

    setVisitorViewsOffset(0);

    loadVisitorViews(visitor.visitorId, 0);
  };

  const closeVisitor = () => {
    setSelectedVisitor(null);

    setVisitorViews([]);
  };

  const loadMoreVisitors = () => {
    loadVisitors(visitorTerm, visitorOffset + 50);
  };

  const loadMoreVisitorViews = () => {
    if (!selectedVisitor) return;

    loadVisitorViews(selectedVisitor.visitorId, visitorViewsOffset + 50);
  };

  const chartData = useMemo(() => {
    return (traffic?.daily || []).map((day) => ({
      ...day,
      label: shortDate(day.date),
    }));
  }, [traffic]);

  const kpis = traffic?.kpis || {};

  const topStores = traffic?.topStores || [];

  const topPages = traffic?.topPages || [];

  const templates = traffic?.templates || [];

  const topCountries = traffic?.topCountries || [];

  const maxViews = useMemo(() => {
    return Math.max(1, ...chartData.map((day) => day.views || 0));
  }, [chartData]);

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Analytics"
        description="Platform traffic and what each tenant is exploring"
        onRefresh={() => {
          if (tab === "tenants") {
            loadTenants(searchTerm);

            loadRecent();
          } else if (trafficView === "visitors") {
            loadVisitors(visitorTerm, 0);
          } else {
            loadTraffic(false);
          }
        }}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("traffic")}
          className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
            tab === "traffic"
              ? "border-indigo-300 bg-indigo-50 text-indigo-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Traffic
        </button>

        <button
          type="button"
          onClick={() => setTab("tenants")}
          className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
            tab === "tenants"
              ? "border-indigo-300 bg-indigo-50 text-indigo-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Tenant activity
        </button>

        {tab === "traffic" && (
          <span className="ml-auto flex items-center gap-1">
            {RANGES.map((range) => (
              <button
                key={range.days}
                type="button"
                onClick={() => setDays(range.days)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  days === range.days
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {range.label}
              </button>
            ))}
          </span>
        )}
      </div>

      {tab === "traffic" ? (
        <div className="space-y-6">
          {/* Sub-view: aggregate overview, or per-visitor detail */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "overview", label: "Overview" },
              { key: "visitors", label: "Visitors" },
            ].map((view) => (
              <button
                key={view.key}
                type="button"
                onClick={() => handleTrafficViewChange(view.key)}
                className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                  trafficView === view.key
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>

          {trafficView === "overview" ? (
            <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Kpi icon={Eye} label="Views today" value={kpis.todayViews} />
            <Kpi
              icon={Users}
              label="Unique visitors"
              value={kpis.visitors}
              accent="text-indigo-500"
            />
            <Kpi
              icon={Store}
              label={`Active stores · ${days}d`}
              value={kpis.activeStores}
              accent="text-orange-500"
            />
            <Kpi
              icon={LogIn}
              label="Login attempts"
              value={kpis.loginAttempts}
              accent="text-emerald-500"
            />
            <Kpi
              icon={UserPlus}
              label="Signups"
              value={kpis.signupAttempts}
              accent="text-fuchsia-500"
            />
            <Kpi
              icon={Eye}
              label={`Views · ${days}d`}
              value={kpis.views}
              accent="text-rose-500"
            />
          </div>

          {/* Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-slate-900">Daily page views</h3>

            <p className="mb-4 text-xs text-slate-400">
              Page views vs unique visitors across storefronts and the platform site
            </p>

            {chartData.length === 0 || loading ? (
              <div className="flex h-56 items-center justify-center text-sm text-slate-400">
                {loading ? "Loading…" : "No traffic recorded in this window yet."}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart
                  data={chartData}
                  margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />

                  <XAxis
                    dataKey="label"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />

                  <YAxis
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, maxViews]}
                    allowDecimals={false}
                  />

                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />

                  <Line
                    type="monotone"
                    dataKey="views"
                    name="Views"
                    stroke="#f97316"
                    strokeWidth={2}
                    dot={false}
                  />

                  <Line
                    type="monotone"
                    dataKey="visitors"
                    name="Unique visitors"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Top stores + pages */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900 mb-1">Top stores</h3>

              <p className="mb-4 text-xs text-slate-400">
                Where the storefront traffic is going
              </p>

              {topStores.length === 0 ? (
                <p className="text-sm text-slate-400">No storefront views yet.</p>
              ) : (
                <div className="space-y-2">
                  {topStores.map((store, index) => (
                    <div
                      key={store.slug}
                      className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
                    >
                      <span className="w-5 text-xs font-semibold text-slate-400">
                        {index + 1}
                      </span>

                      <Store className="h-4 w-4 shrink-0 text-slate-400" />

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-800 truncate">
                          {store.name}
                        </div>

                        <div className="text-[11px] text-slate-400">
                          <StoreSlugLink slug={store.slug} /> · {templateLabel(store.template)}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold text-slate-800">
                          {store.views.toLocaleString("en-IN")}
                        </div>

                        <div className="text-[11px] text-slate-400">
                          {store.visitors} unique
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold text-slate-900 mb-1">Top pages</h3>

                <p className="mb-4 text-xs text-slate-400">
                  Which pages visitors are opening
                </p>

                {topPages.length === 0 ? (
                  <p className="text-sm text-slate-400">No page views yet.</p>
                ) : (
                  <div className="space-y-2">
                    {topPages.slice(0, 8).map((page) => (
                      <div
                        key={`${page.path}-${page.views}`}
                        className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
                      >
                        <Eye className="h-4 w-4 shrink-0 text-slate-400" />

                        <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-600">
                          {page.path}
                        </span>

                        <span className="shrink-0 text-sm font-semibold text-slate-800">
                          {page.views.toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold text-slate-900 mb-1">Storefront types</h3>

                <p className="mb-4 text-xs text-slate-400">
                  Which templates attract the traffic
                </p>

                <div className="flex flex-wrap gap-2">
                  {templates.length === 0 ? (
                    <p className="text-sm text-slate-400">No data yet.</p>
                  ) : (
                    templates.map((item) => (
                      <span
                        key={item.template}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        {templateLabel(item.template)}

                        <span className="font-bold">
                          {item.views.toLocaleString("en-IN")}
                        </span>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Top countries - where the traffic comes from */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900 mb-1">Top countries</h3>

              <p className="mb-4 text-xs text-slate-400">
                Best-effort from each visitor's browser timezone
              </p>

              {topCountries.length === 0 ? (
                <p className="text-sm text-slate-400">No geo data yet.</p>
              ) : (
                <div className="space-y-2">
                  {topCountries.slice(0, 8).map((item) => (
                    <div
                      key={item.country}
                      className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
                    >
                      <Globe className="h-4 w-4 shrink-0 text-slate-400" />

                      <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                        {item.country}
                      </span>

                      <span className="shrink-0 text-sm font-semibold text-slate-800">
                        {item.views.toLocaleString("en-IN")}
                      </span>

                      <span className="shrink-0 text-[11px] text-slate-400">
                        {item.visitors} visitors
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
            </>
          ) : (
            /* ============ VISITORS: UNIQUE VIEWERS ============ */
            <div className="space-y-4">
              {selectedVisitor ? (
                <>
                  <button
                    type="button"
                    onClick={closeVisitor}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to visitors
                  </button>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="mb-4 flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-all font-mono text-sm font-semibold text-slate-900">
                          {selectedVisitor.visitorId}
                        </h3>

                        <p className="mt-1 text-xs text-slate-400">
                          {visitorViewsTotal} page views · first seen{" "}
                          {formatLastActivity(selectedVisitor.firstSeenAt)}
                        </p>
                      </div>

                      <span className="shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                        <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
                        {selectedVisitor.country || "Unknown location"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <div className="text-[11px] text-slate-400">Views</div>

                        <div className="text-lg font-bold text-slate-900">
                          {selectedVisitor.views}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-400">Pages</div>

                        <div className="text-lg font-bold text-slate-900">
                          {selectedVisitor.pages}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-400">Device</div>

                        <div className="text-sm font-semibold text-slate-800">
                          {selectedVisitor.deviceType || "-"}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-400">
                          Timezone
                        </div>

                        <div className="text-sm font-semibold text-slate-800">
                          {selectedVisitor.timezone || "-"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-200 px-5 py-4">
                      <h3 className="font-bold text-slate-900">
                        View timeline
                      </h3>

                      <p className="text-xs text-slate-400">
                        Every page this visitor opened, newest first
                      </p>
                    </div>

                    {visitorViewsLoading && visitorViews.length === 0 ? (
                      <div className="px-5 py-8 text-center text-sm text-slate-400">
                        Loading views…
                      </div>
                    ) : visitorViews.length === 0 ? (
                      <div className="px-5 py-8 text-center text-sm text-slate-400">
                        No page views recorded for this visitor.
                      </div>
                    ) : (
                      <>
                        <div className="divide-y divide-slate-100">
                          {visitorViews.map((view) => (
                            <div
                              key={view.id}
                              className="flex items-start gap-3 px-5 py-3"
                            >
                              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-400" />

                              <div className="min-w-0 flex-1">
                                <div className="truncate font-mono text-xs text-slate-800">
                                  {view.pagePath}
                                </div>

                                <div className="truncate text-[11px] text-slate-400">
                                  <span className="font-medium text-slate-500">
                                    {view.tenantName ||
                                      (view.tenantSlug ? (
                                        <StoreSlugLink
                                          slug={view.tenantSlug}
                                          prefix=""
                                        />
                                      ) : (
                                        "Platform site"
                                      ))}
                                  </span>

                                  {view.referrer
                                    ? ` · via ${referrerHost(view.referrer)}`
                                    : " · direct"}
                                </div>
                              </div>

                              <div className="shrink-0 text-right">
                                <div className="text-[11px] font-medium text-slate-600">
                                  {formatLastActivity(view.createdAt)}
                                </div>

                                <div className="text-[10px] text-slate-400">
                                  {view.country || "-"}
                                  {view.clientIp
                                    ? ` · ${maskIp(view.clientIp)}`
                                    : ""}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {visitorViewsOffset + 50 < visitorViewsTotal && (
                          <div className="border-t border-slate-200 p-3 text-center">
                            <button
                              type="button"
                              onClick={loadMoreVisitorViews}
                              disabled={visitorViewsLoading}
                              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {visitorViewsLoading
                                ? "Loading…"
                                : "Load more views"}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                      <input
                        value={visitorQuery}
                        onChange={(event) =>
                          setVisitorQuery(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") handleVisitorSearch();
                        }}
                        placeholder="Search visitor id or page path…"
                        className="w-72 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-300"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleVisitorSearch}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Search
                    </button>

                    <span className="ml-auto text-xs text-slate-400">
                      {visitorTotal} unique{" "}
                      {visitorTotal === 1 ? "visitor" : "visitors"} · last{" "}
                      {days} days
                    </span>
                  </div>

                  {visitorLoading && visitors.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
                      Loading visitors…
                    </div>
                  ) : visitors.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
                      No page-view visitors in this window yet. Traffic starts
                      collecting location and time details for every unique
                      viewer automatically.
                    </div>
                  ) : (
                    <>
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-400">
                              <th className="px-4 py-3 font-medium">
                                Visitor
                              </th>

                              <th className="px-4 py-3 font-medium">
                                Location
                              </th>

                              <th className="px-4 py-3 font-medium">Device</th>

                              <th className="px-4 py-3 font-medium text-right">
                                Pages
                              </th>

                              <th className="px-4 py-3 font-medium text-right">
                                Views
                              </th>

                              <th className="px-4 py-3 font-medium text-right">
                                Last seen
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {visitors.map((visitor) => (
                              <tr
                                key={visitor.visitorId}
                                onClick={() => openVisitor(visitor)}
                                className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                              >
                                <td className="px-4 py-3">
                                  <div className="break-all font-mono text-xs text-slate-800">
                                    {shortVisitorId(visitor.visitorId)}
                                  </div>

                                  <div className="text-[11px] text-slate-400">
                                    first seen{" "}
                                    {formatLastActivity(visitor.firstSeenAt)}
                                  </div>
                                </td>

                                <td className="px-4 py-3 text-xs text-slate-600">
                                  <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-slate-400" />
                                  {visitor.country || "Unknown"}
                                </td>

                                <td className="px-4 py-3 text-xs text-slate-500">
                                  {visitor.deviceType || "-"}
                                </td>

                                <td className="px-4 py-3 text-right text-slate-700">
                                  {visitor.pages}
                                </td>

                                <td className="px-4 py-3 text-right">
                                  <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                                    {visitor.views}
                                  </span>
                                </td>

                                <td className="px-4 py-3 text-right text-xs text-slate-500">
                                  {formatLastActivity(visitor.lastSeenAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {visitorOffset + 50 < visitorTotal && (
                        <div className="text-center">
                          <button
                            type="button"
                            onClick={loadMoreVisitors}
                            disabled={visitorLoading}
                            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {visitorLoading
                              ? "Loading…"
                              : "Load more visitors"}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ============ TENANT ACTIVITY TAB ============ */
        <div className="space-y-6">
          {!selectedTenant ? (
            <>
              {recent.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-bold text-slate-900 mb-1">
                    Latest activity
                  </h3>

                  <p className="mb-4 text-xs text-slate-400">
                    What tenants are doing across their dashboards right now
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {recent.map((entry) => (
                      <div
                        key={entry.id || `${entry.tenantId}-${entry.createdAt}-${entry.eventType}`}
                        className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-800">
                            {entry.tenantName ||
                              (entry.tenantSlug ? (
                                <StoreSlugLink
                                  slug={entry.tenantSlug}
                                  prefix=""
                                />
                              ) : (
                                "Store"
                              ))}
                          </div>

                          <div className="truncate text-xs text-slate-500">
                            {RECENT_LABELS[entry.eventType] || entry.eventType}
                            {entry.pagePath &&
                              entry.pagePath !== "/business/features" &&
                              ` · ${entry.pagePath}`}
                          </div>
                        </div>

                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatLastActivity(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") handleSearch();
                    }}
                    placeholder="Search stores by name or slug…"
                    className="w-72 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-300"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSearch}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Search
                </button>

                <span className="ml-auto text-xs text-slate-400">
                  {tenants.length} {tenants.length === 1 ? "store" : "stores"}
                </span>
              </div>

              {tenants.length === 0 && !loading ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
                  No stores found. Once tenants sign in and explore their
                  dashboard, their activity shows up here.
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-400">
                        <th className="px-4 py-3 font-medium">Store</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium text-right">
                          Sign-ins
                        </th>
                        <th className="px-4 py-3 font-medium text-right">
                          Activity
                        </th>
                        <th className="px-4 py-3 font-medium text-right">
                          Last active
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {tenants.map((tenant) => (
                        <tr
                          key={tenant.id}
                          onClick={() => setSelectedTenant(tenant)}
                          className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-800">
                              {tenant.name || "Unnamed store"}
                            </div>

                            <div className="text-xs text-slate-400">
                              <StoreSlugLink slug={tenant.slug} />
                            </div>
                          </td>

                          <td className="px-4 py-3 text-xs text-slate-500">
                            {templateLabel(tenant.template)}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                              {tenant.logins}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-right text-slate-700">
                            {tenant.events}
                          </td>

                          <td className="px-4 py-3 text-right text-xs text-slate-500">
                            {formatLastActivity(tenant.lastActivityAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSelectedTenant(null)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to stores
              </button>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-slate-900">
                      {selectedTenant.name || "Unnamed store"}
                    </h3>

                    <p className="text-sm text-slate-500">
                      <StoreSlugLink slug={selectedTenant.slug} />
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      What {selectedTenant.name || "this tenant"} is doing in
                      their dashboard - which features they explore and when
                      they sign in.
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                    {templateLabel(selectedTenant.template)}
                  </span>
                </div>

                <TenantActivityFeed tenantId={selectedTenant.id} />
              </div>
            </>
          )}
        </div>
      )}
    </main>
  );
}