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
  ArrowUpToLine,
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
  feature_interest: "Showed interest in a feature",
  dashboard_error: "Dashboard error",
  payment_submitted: "Submitted a plan payment",
  feature_requested: "Requested a feature",
  feature_deactivated: "Turned off a feature",
  free_plan_activated: "Activated the free plan",
};

const VISITOR_EVENT_LABELS = {
  page_view: "Opened a page",
  signup_attempt: "Started signup",
  signup_otp_sent: "OTP sent",
  signup_verification_attempt: "Entered OTP verification",
  signup_completed: "Business created",
  signup_failed: "Signup failed",
  login_attempt: "Started customer login",
};

function visitorJourneyStatus(visitor) {
  switch (visitor?.lastEventType) {
    case "signup_completed":
      return {
        title: "Business created",
        detail: visitor.tenantSlug
          ? `Created store: ${visitor.tenantSlug}`
          : "Signup completed successfully",
        tone: "bg-emerald-50 text-emerald-700",
      };
    case "signup_failed":
      return {
        title: "Signup problem",
        detail: "Stopped during OTP verification or business creation",
        tone: "bg-rose-50 text-rose-700",
      };
    case "signup_verification_attempt":
      return {
        title: "Waiting after OTP",
        detail: "Entered OTP verification but did not complete business creation",
        tone: "bg-amber-50 text-amber-700",
      };
    case "signup_otp_sent":
      return {
        title: "Stopped at OTP",
        detail: "OTP was sent, but verification did not happen",
        tone: "bg-amber-50 text-amber-700",
      };
    case "signup_attempt":
      return {
        title: "Signup started",
        detail: "Did not reach the OTP-sent step",
        tone: "bg-orange-50 text-orange-700",
      };
    default:
      return {
        title: "Only browsing",
        detail: "Viewed pages but did not start signup",
        tone: "bg-slate-100 text-slate-700",
      };
  }
}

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

function dateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultDateRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 13);
  return { from: dateInputValue(start), to: dateInputValue(end) };
}

function dayCount(from, to) {
  if (!from || !to || from > to) return 0;
  return (
    Math.floor(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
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

function downloadTrafficCsv(traffic, from, to) {
  if (!traffic) return;

  const rows = [
    ["Indocia Market Intelligence"],
    ["Date range", `${from} to ${to}`],
    [],
    ["Daily activity"],
    [
      "Date",
      "Page views",
      "Unique visitors",
      "Signup attempts",
      "Active tenants",
      "Tenant events",
      "Tenant logins",
    ],
    ...(traffic.daily || []).map((day) => [
      day.date,
      day.views,
      day.visitors,
      day.signupAttempts,
      day.activeTenants,
      day.tenantEvents,
      day.tenantLogins,
    ]),
    [],
    ["Traffic sources"],
    ["Source", "Medium", "Campaign", "Views", "Visitors"],
    ...(traffic.sources || []).map((item) => [
      item.source,
      item.medium,
      item.campaign,
      item.views,
      item.visitors,
    ]),
    [],
    ["Catalog searches"],
    ["Search query", "Searches", "Visitors"],
    ...(traffic.searches || []).map((item) => [
      item.query,
      item.searches,
      item.visitors,
    ]),
    [],
    ["Top pages"],
    ["Page", "Views"],
    ...(traffic.topPages || []).map((item) => [item.path, item.views]),
    [],
    ["Top stores"],
    ["Store", "Slug", "Views", "Visitors"],
    ...(traffic.topStores || []).map((item) => [
      item.name,
      item.slug,
      item.views,
      item.visitors,
    ]),
    [],
    ["Countries"],
    ["Country", "Views", "Visitors"],
    ...(traffic.topCountries || []).map((item) => [
      item.country,
      item.views,
      item.visitors,
    ]),
  ];

  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value ?? "");
          const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
          return `"${safeText.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `indocia-market-intelligence-${from}-to-${to}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function saveCsv(filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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

  const [initialRange] = useState(defaultDateRange);
  const [dateFrom, setDateFrom] = useState(initialRange.from);
  const [dateTo, setDateTo] = useState(initialRange.to);
  const [draftFrom, setDraftFrom] = useState(initialRange.from);
  const [draftTo, setDraftTo] = useState(initialRange.to);
  const days = dayCount(dateFrom, dateTo);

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
  const [appliedSearchTerm, setAppliedSearchTerm] = useState("");

  const [tenants, setTenants] = useState([]);

  const [recent, setRecent] = useState([]);

  const [selectedTenant, setSelectedTenant] = useState(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [exportingActivity, setExportingActivity] = useState(false);
  const [exportNotice, setExportNotice] = useState("");

  const loadTraffic = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");

      try {
        const result = await platformApi("analytics-traffic", {
          query: { from: dateFrom, to: dateTo },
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
    [dateFrom, dateTo],
  );

  const loadTenants = useCallback(
    async (term) => {
      try {
        const result = await platformApi("analytics-tenants", {
          query: {
            query: term || undefined,
            from: dateFrom,
            to: dateTo,
            limit: 100,
          },
        });

        setTenants(result.tenants || []);
      } catch (err) {
        console.error("Tenant activity load error:", err);

        setError(err?.message || "Unable to load tenant activity.");
      }
    },
    [dateFrom, dateTo],
  );

  const loadRecent = useCallback(async () => {
    try {
      const result = await platformApi("analytics-recent", {
        query: { limit: 12, from: dateFrom, to: dateTo },
      });

      setRecent(result.entries || []);
    } catch (err) {
      console.error("Recent activity load error:", err);
    }
  }, [dateFrom, dateTo]);

  const loadVisitors = useCallback(
    async (term, useOffset) => {
      setVisitorLoading(true);

      try {
        const result = await platformApi("analytics-visitors", {
          query: {
            from: dateFrom,
            to: dateTo,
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
    [dateFrom, dateTo],
  );

  const loadVisitorViews = useCallback(
    async (visitorId, useOffset) => {
      setVisitorViewsLoading(true);

      try {
        const result = await platformApi("analytics-visitor-views", {
          query: {
            visitorId,
            from: dateFrom,
            to: dateTo,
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
    },
    [dateFrom, dateTo],
  );

  useEffect(() => {
    if (tab === "traffic") {
      if (trafficView === "visitors") loadVisitors(visitorTerm, 0);
      else loadTraffic();
    } else {
      loadTenants(appliedSearchTerm);
      loadRecent();
    }
  }, [
    tab,
    trafficView,
    dateFrom,
    dateTo,
    loadTraffic,
    loadVisitors,
    visitorTerm,
    loadTenants,
    appliedSearchTerm,
    loadRecent,
  ]);

  const applyDateRange = () => {
    const count = dayCount(draftFrom, draftTo);
    if (!count) {
      setError(
        "Choose a valid date range with the start date on or before the end date.",
      );
      return;
    }
    if (count > 366) {
      setError("Date ranges are limited to 366 days.");
      return;
    }
    setError("");
    setSelectedVisitor(null);
    setVisitorViews([]);
    setDateFrom(draftFrom);
    setDateTo(draftTo);
  };

  const selectQuickRange = (rangeDays) => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - rangeDays + 1);
    const from = dateInputValue(start);
    const to = dateInputValue(end);
    setDraftFrom(from);
    setDraftTo(to);
    setDateFrom(from);
    setDateTo(to);
    setSelectedVisitor(null);
    setVisitorViews([]);
  };

  const exportTenantActivity = async () => {
    setExportingActivity(true);
    setExportNotice("");
    try {
      const result = await platformApi("analytics-tenant-activity-export", {
        query: {
          from: dateFrom,
          to: dateTo,
          query: appliedSearchTerm || undefined,
        },
      });
      const rows = [
        [
          "Date",
          "Store",
          "Slug",
          "Actor",
          "Event",
          "Page",
          "Details",
          "Tenant ID",
          "Event ID",
        ],
        ...(result.entries || []).map((entry) => [
          entry.createdAt,
          entry.tenantName,
          entry.tenantSlug,
          entry.actorName,
          RECENT_LABELS[entry.eventType] || entry.eventType,
          entry.pagePath,
          entry.detail ? JSON.stringify(entry.detail) : "",
          entry.tenantId,
          entry.id,
        ]),
      ];
      saveCsv(`indocia-tenant-activity-${dateFrom}-to-${dateTo}.csv`, rows);
      if (result.truncated) {
        setExportNotice(
          "Export reached the 25,000 event limit. Narrow the date range to include all events.",
        );
      } else {
        setExportNotice(
          `${result.entries?.length || 0} activity events exported.`,
        );
      }
    } catch (err) {
      setError(err?.message || "Unable to export tenant activity.");
    } finally {
      setExportingActivity(false);
    }
  };

  const handleSearch = () => {
    setSelectedTenant(null);
    setAppliedSearchTerm(searchTerm.trim());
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

  const signupStarts = Number(kpis.signupAttempts || 0);
  const signupCompleted = Number(kpis.signupCompleted || 0);
  const signupFailed = Number(kpis.signupFailed || 0);
  const signupDropOffs = Math.max(0, signupStarts - signupCompleted);
  const signupCompletionRate = signupStarts
    ? Math.round((signupCompleted / signupStarts) * 100)
    : 0;
  const topSource = traffic?.sources?.[0] || null;
  const sourceConversion = traffic?.sourceConversion || [];
  const attention = traffic?.attention || { tenantErrors: [], featureInterest: [] };
  const dropOffOwners = attention.signupDropOffs || [];

  const maxViews = useMemo(() => {
    return Math.max(
      1,
      ...chartData.map((day) =>
        Math.max(
          day.views || 0,
          day.tenantEvents || 0,
          day.signupAttempts || 0,
        ),
      ),
    );
  }, [chartData]);

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Analytics"
        description="Platform traffic and what each tenant is exploring"
        onRefresh={() => {
          if (tab === "tenants") {
            loadTenants(appliedSearchTerm);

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

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("traffic")}
          className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${ tab === "traffic" ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
        >
          Traffic
        </button>

        <button
          type="button"
          onClick={() => setTab("tenants")}
          className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${ tab === "tenants" ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
        >
          Tenant activity
        </button>

        {tab === "traffic" && (
          <span className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => downloadTrafficCsv(traffic, dateFrom, dateTo)}
              disabled={!traffic}
              className="mr-2 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <ArrowUpToLine className="h-3.5 w-3.5" />
              Export CSV
            </button>
            {RANGES.map((range) => (
              <button
                key={range.days}
                type="button"
                onClick={() => selectQuickRange(range.days)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${ days === range.days ? "border-slate-900 bg-primary text-primary-foreground" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
              >
                {range.label}
              </button>
            ))}
          </span>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <label className="grid gap-1 text-xs font-medium text-slate-500">
          From
          <input
            type="date"
            value={draftFrom}
            max={draftTo || undefined}
            onChange={(event) => setDraftFrom(event.target.value)}
            className="h-9 rounded-lg border border-slate-200 px-2 text-sm text-slate-800"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-500">
          Through
          <input
            type="date"
            value={draftTo}
            min={draftFrom || undefined}
            max={dateInputValue(new Date())}
            onChange={(event) => setDraftTo(event.target.value)}
            className="h-9 rounded-lg border border-slate-200 px-2 text-sm text-slate-800"
          />
        </label>
        <button
          type="button"
          onClick={applyDateRange}
          disabled={
            !dayCount(draftFrom, draftTo) || dayCount(draftFrom, draftTo) > 366
          }
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Apply dates
        </button>
        <span className="text-xs text-slate-400">
          Showing {dateFrom} through {dateTo}
        </span>
      </div>

      {tab === "traffic" ? (
        <div className="space-y-6">
          {/* Sub-view: aggregate overview, or per-visitor detail */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "overview", label: "Overview" },
              { key: "visitors", label: "Visitor journeys" },
            ].map((view) => (
              <button
                key={view.key}
                type="button"
                onClick={() => handleTrafficViewChange(view.key)}
                className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${ trafficView === view.key ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
              >
                {view.label}
              </button>
            ))}
          </div>

          {trafficView === "overview" ? (
            <>
              {/* KPI cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                <Kpi icon={Eye} label="Views in period" value={kpis.views} />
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
                  accent="text-primary"
                />
                <Kpi
                  icon={LogIn}
                  label="Login attempts"
                  value={kpis.loginAttempts}
                  accent="text-emerald-500"
                />
                <Kpi
                  icon={UserPlus}
                  label="Signup starts"
                  value={kpis.signupAttempts}
                  accent="text-fuchsia-500"
                />
                <Kpi
                  icon={UserPlus}
                  label="Signup completed"
                  value={signupCompleted}
                  accent="text-emerald-500"
                />
                <Kpi
                  icon={UserPlus}
                  label="Signup drop-offs"
                  value={signupDropOffs}
                  accent="text-rose-500"
                />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Signup funnel</p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">Are visitors becoming businesses?</h3>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">{signupCompletionRate}% completed</span>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {[
                      { label: "Started", value: signupStarts, tone: "bg-indigo-500" },
                      { label: "Created", value: signupCompleted, tone: "bg-emerald-500" },
                      { label: "Did not finish", value: signupDropOffs, tone: "bg-rose-500" },
                    ].map((step) => (
                      <div key={step.label} className="rounded-xl bg-slate-50 p-3">
                        <span className={`block h-1.5 rounded-full ${step.tone}`} />
                        <div className="mt-3 text-xl font-bold text-slate-900">{step.value.toLocaleString("en-IN")}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{step.label}</div>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 text-sm text-slate-600">
                    {signupStarts === 0
                      ? "No one has started signup in this period yet. Focus first on traffic and signup-page visits."
                      : signupDropOffs === 0
                        ? "Everyone who started has completed signup so far. Keep the current flow simple."
                        : `${signupDropOffs} visitor${signupDropOffs === 1 ? "" : "s"} left before creating a business. Check the signup flow, OTP delivery, and recent failed-signup events.`}
                    {signupFailed > 0 && ` ${signupFailed} signup request${signupFailed === 1 ? " was" : "s were"} recorded as failed.`}
                  </p>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">What to focus on</p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">Traffic quality and next step</h3>
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
                      <span className="font-semibold text-slate-900">Best source: </span>
                      {topSource
                        ? `${topSource.source} brought ${topSource.visitors} unique visitor${topSource.visitors === 1 ? "" : "s"}${topSource.campaign ? ` via ${topSource.campaign}` : ""}.`
                        : "Source data will appear after visitors arrive from a referrer or UTM campaign."}
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
                      <span className="font-semibold text-slate-900">Interest: </span>
                      {topPages.length
                        ? `${topPages[0].path} is the most opened page with ${topPages[0].views} views.`
                        : "Page interest will appear after traffic is recorded."}
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3 text-amber-800">
                      <span className="font-semibold">Recommended action: </span>
                      {signupStarts > 0 && signupCompletionRate < 50
                        ? "Review OTP delivery and signup steps—less than half of starters have completed."
                        : topSource
                          ? "Use the same UTM campaign/source pattern in your next promotion so results stay comparable."
                          : "Add UTM links to ads, Instagram, WhatsApp, and partner links to see exactly what drives signups."}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTrafficViewChange("visitors")}
                      className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                    >
                      Open visitor journeys and see where people stopped
                    </button>
                  </div>
                </section>
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Needs attention</p>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">Problems that need a decision</h3>
                    <p className="mt-1 text-sm text-slate-500">Only signup drop-offs and actual dashboard errors are shown here.</p>
                  </div>
                  <button type="button" onClick={() => handleTrafficViewChange("visitors")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    Open journeys
                  </button>
                </div>
                <div className="mt-4 grid gap-3 lg:grid-cols-3">
                  {signupDropOffs > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div className="font-semibold text-amber-900">{signupDropOffs} signup drop-off{signupDropOffs === 1 ? "" : "s"}</div>
                      <p className="mt-1 text-xs leading-5 text-amber-800">People started signup but did not create a business. Open visitor journeys to see whether they stopped at OTP or verification.</p>
                      {dropOffOwners.length > 0 && (
                        <div className="mt-2 rounded-lg border border-amber-200 bg-white/80 p-2 text-[11px] text-slate-700">
                          <div className="font-bold text-amber-800">{attention.signupDropOffsCount || dropOffOwners.length} owner details</div>
                          {dropOffOwners.slice(0, 5).map((owner) => (
                            <div key={owner.visitorId} className="mt-1 flex justify-between gap-2">
                              <span className="min-w-0 truncate">{owner.ownerName || "Unnamed"} · {owner.ownerPhone || "No phone"}</span>
                              <span className="shrink-0 font-semibold text-amber-700">{owner.step}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {signupFailed > 0 && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                      <div className="font-semibold text-rose-900">{signupFailed} failed signup request{signupFailed === 1 ? "" : "s"}</div>
                      <p className="mt-1 text-xs leading-5 text-rose-800">Review the journey timeline for the affected visitor to identify the failed stage.</p>
                    </div>
                  )}
                  {(attention.tenantErrors || []).slice(0, 3).map((item) => (
                    <div key={item.tenantId} className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                      <div className="font-semibold text-rose-900">{item.name}: {item.errors} dashboard error{item.errors === 1 ? "" : "s"}</div>
                      <p className="mt-1 text-xs leading-5 text-rose-800">Last reported on {item.lastPagePath || "an unknown dashboard page"}. Open Tenant activity to investigate.</p>
                    </div>
                  ))}
                  {!signupDropOffs && !signupFailed && !(attention.tenantErrors || []).length && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">No signup failures or dashboard errors were recorded in this period.</div>
                  )}
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-bold text-slate-900">Which source creates businesses?</h3>
                  <p className="mt-1 text-xs text-slate-500">Compare visitors with people who actually completed signup.</p>
                  {sourceConversion.length === 0 ? <p className="mt-4 text-sm text-slate-400">Source conversion data appears after tracked signup journeys are collected.</p> : (
                    <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs text-slate-400"><tr><th className="pb-2 font-medium">Source</th><th className="pb-2 text-right font-medium">Visitors</th><th className="pb-2 text-right font-medium">Started</th><th className="pb-2 text-right font-medium">Created</th><th className="pb-2 text-right font-medium">Rate</th></tr></thead><tbody className="divide-y divide-slate-100">{sourceConversion.map((item) => { const rate = item.signupStarts ? Math.round((item.signupCompleted / item.signupStarts) * 100) : 0; return <tr key={item.source}><td className="py-2.5 font-medium text-slate-700">{item.source}</td><td className="py-2.5 text-right">{item.visitors}</td><td className="py-2.5 text-right">{item.signupStarts}</td><td className="py-2.5 text-right font-semibold text-emerald-700">{item.signupCompleted}</td><td className="py-2.5 text-right">{rate}%</td></tr>; })}</tbody></table></div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-bold text-slate-900">What tenants want next</h3>
                  <p className="mt-1 text-xs text-slate-500">Features tenants opened or added from the Features page.</p>
                  {(attention.featureInterest || []).length === 0 ? <p className="mt-4 text-sm text-slate-400">Feature interest appears after tenants explore the Features page.</p> : <div className="mt-4 space-y-2">{attention.featureInterest.map((item, index) => <div key={item.featureKey} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5"><span className="w-5 text-xs font-bold text-slate-400">{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{item.featureKey}</span><span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-700">{item.count} interest action{item.count === 1 ? "" : "s"}</span></div>)}</div>}
                </section>
              </div>

              {/* Chart */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold text-slate-900">Daily page views</h3>

                <p className="mb-4 text-xs text-slate-400">
                  Page views vs unique visitors across storefronts and the
                  platform site
                </p>

                {chartData.length === 0 || loading ? (
                  <div className="flex h-56 items-center justify-center text-sm text-slate-400">
                    {loading
                      ? "Loading…"
                      : "No traffic recorded in this window yet."}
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

                      <Tooltip
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />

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
                      <Line
                        type="monotone"
                        dataKey="signupAttempts"
                        name="Signup attempts"
                        stroke="#0f766e"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="tenantEvents"
                        name="Tenant events"
                        stroke="#e11d48"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h3 className="font-bold text-slate-900">Daily activity</h3>
                  <p className="text-xs text-slate-400">
                    Traffic and tenant activity by day
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-4 py-3 text-right font-medium">
                          Views
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Visitors
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Signups
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Active tenants
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Tenant events
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Logins
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(traffic?.daily || [])
                        .slice()
                        .reverse()
                        .map((day) => (
                          <tr key={day.date}>
                            <td className="px-4 py-3 font-medium text-slate-800">
                              {shortDate(day.date)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {day.views}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {day.visitors}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {day.signupAttempts}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {day.activeTenants}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {day.tenantEvents}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {day.tenantLogins}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Top stores + pages */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-bold text-slate-900 mb-1">Top stores</h3>

                  <p className="mb-4 text-xs text-slate-400">
                    Where the storefront traffic is going
                  </p>

                  {topStores.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      No storefront views yet.
                    </p>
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
                              <StoreSlugLink slug={store.slug} /> ·{" "}
                              {templateLabel(store.template)}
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
                      <p className="text-sm text-slate-400">
                        No page views yet.
                      </p>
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
                    <h3 className="font-bold text-slate-900 mb-1">
                      Storefront types
                    </h3>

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
                  <h3 className="font-bold text-slate-900 mb-1">
                    Top countries
                  </h3>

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

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-bold text-slate-900">Visitor sources</h3>
                  <p className="mb-4 mt-1 text-xs text-slate-400">
                    First-touch campaign or referring site. New attribution data
                    starts collecting after this update.
                  </p>
                  {(traffic?.sources || []).length === 0 ? (
                    <p className="text-sm text-slate-400">
                      No source data in this period yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-100 text-xs text-slate-400">
                          <tr>
                            <th className="py-2 font-medium">Source</th>
                            <th className="py-2 font-medium">Campaign</th>
                            <th className="py-2 text-right font-medium">
                              Visitors
                            </th>
                            <th className="py-2 text-right font-medium">
                              Views
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(traffic?.sources || []).map((item) => (
                            <tr
                              key={`${item.source}-${item.medium || ""}-${item.campaign || ""}`}
                            >
                              <td className="py-2.5 text-slate-700">
                                {item.source}
                              </td>
                              <td className="py-2.5 text-xs text-slate-500">
                                {item.campaign || item.medium || "-"}
                              </td>
                              <td className="py-2.5 text-right">
                                {item.visitors}
                              </td>
                              <td className="py-2.5 text-right">
                                {item.views}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-bold text-slate-900">
                    What visitors search
                  </h3>
                  <p className="mb-4 mt-1 text-xs text-slate-400">
                    Catalog searches from storefront home and all-products
                    pages.
                  </p>
                  {(traffic?.searches || []).length === 0 ? (
                    <p className="text-sm text-slate-400">
                      No catalog searches in this period yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-100 text-xs text-slate-400">
                          <tr>
                            <th className="py-2 font-medium">Search term</th>
                            <th className="py-2 text-right font-medium">
                              Searches
                            </th>
                            <th className="py-2 text-right font-medium">
                              Visitors
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(traffic?.searches || []).map((item) => (
                            <tr key={item.query}>
                              <td className="max-w-[18rem] truncate py-2.5 text-slate-700">
                                {item.query}
                              </td>
                              <td className="py-2.5 text-right">
                                {item.searches}
                              </td>
                              <td className="py-2.5 text-right">
                                {item.visitors}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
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
                    className="inline-flex items-center gap-1.5 text-sm font-medium border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
                          {visitorViewsTotal} journey events · first seen{" "}
                          {formatLastActivity(selectedVisitor.firstSeenAt)}
                        </p>
                      </div>

                      <span className="shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                        <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
                        {[
                          selectedVisitor.city,
                          selectedVisitor.region,
                          selectedVisitor.country,
                        ]
                          .filter(Boolean)
                          .join(", ") || "Unknown location"}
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
                        Journey timeline
                      </h3>

                      <p className="text-xs text-slate-400">
                        Every page and signup event, newest first
                      </p>
                    </div>

                    {visitorViewsLoading && visitorViews.length === 0 ? (
                      <div className="px-5 py-8 text-center text-sm text-slate-400">
                        Loading views…
                      </div>
                    ) : visitorViews.length === 0 ? (
                      <div className="px-5 py-8 text-center text-sm text-slate-400">
                        No tracked journey events for this visitor.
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
                                <div className="truncate text-xs font-semibold text-slate-800">
                                  {VISITOR_EVENT_LABELS[view.eventType] || view.eventType}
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

                                  {view.pagePath && ` · ${view.pagePath}`}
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
                                  {[view.city, view.region, view.country]
                                    .filter(Boolean)
                                    .join(", ") || "Unknown"}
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
                              className="rounded-xl border px-4 py-2 text-xs font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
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
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      Search
                    </button>

                    <span className="ml-auto text-xs text-slate-400">
                      {visitorTotal} unique{" "}
                      {visitorTotal === 1 ? "visitor" : "visitors"} · last{" "}
                      {dateFrom} to {dateTo}
                    </span>
                  </div>

                  {visitorLoading && visitors.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
                      Loading visitors…
                    </div>
                  ) : visitors.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
                      No visitors or signup journeys were recorded in this window yet.
                    </div>
                  ) : (
                    <>
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-400">
                              <th className="px-4 py-3 font-medium">Visitor journey</th>

                              <th className="px-4 py-3 font-medium">Current status</th>

                              <th className="px-4 py-3 font-medium">Came from</th>

                              <th className="px-4 py-3 font-medium">
                                Location
                              </th>

                              <th className="px-4 py-3 font-medium">Device</th>

                              <th className="px-4 py-3 font-medium text-right">
                                Last activity
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {visitors.map((visitor) => {
                              const status = visitorJourneyStatus(visitor);

                              return <tr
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

                                <td className="px-4 py-3">
                                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}>
                                    {status.title}
                                  </span>
                                  <div className="mt-1 max-w-56 text-[11px] leading-4 text-slate-500">
                                    {status.detail}
                                  </div>
                                </td>

                                <td className="px-4 py-3 text-xs font-medium text-slate-600">
                                  {visitor.source || "Direct / unknown"}
                                </td>

                                <td className="px-4 py-3 text-xs text-slate-600">
                                  <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-slate-400" />
                                  {[
                                    visitor.city,
                                    visitor.region,
                                    visitor.country,
                                  ]
                                    .filter(Boolean)
                                    .join(", ") || "Unknown"}
                                </td>

                                <td className="px-4 py-3 text-xs text-slate-500">
                                  {visitor.deviceType || "-"}
                                </td>

                                <td className="px-4 py-3 text-right text-xs text-slate-500">
                                  {formatLastActivity(visitor.lastSeenAt)}
                                </td>
                              </tr>;
                            })}
                          </tbody>
                        </table>
                      </div>

                      {visitorOffset + 50 < visitorTotal && (
                        <div className="text-center">
                          <button
                            type="button"
                            onClick={loadMoreVisitors}
                            disabled={visitorLoading}
                            className="rounded-xl border px-4 py-2 text-xs font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
                          >
                            {visitorLoading ? "Loading…" : "Load more visitors"}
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
                        key={
                          entry.id ||
                          `${entry.tenantId}-${entry.createdAt}-${entry.eventType}`
                        }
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
                <button
                  type="button"
                  onClick={exportTenantActivity}
                  disabled={exportingActivity}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
                >
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                  {exportingActivity ? "Exporting…" : "Export activity CSV"}
                </button>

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
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Search
                </button>

                <span className="ml-auto text-xs text-slate-400">
                  {tenants.length} {tenants.length === 1 ? "store" : "stores"}
                </span>
              </div>

              {exportNotice && (
                <p className="-mt-3 text-xs text-slate-500">{exportNotice}</p>
              )}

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

                <TenantActivityFeed
                  tenantId={selectedTenant.id}
                  from={dateFrom}
                  to={dateTo}
                />
              </div>
            </>
          )}
        </div>
      )}
    </main>
  );
}
