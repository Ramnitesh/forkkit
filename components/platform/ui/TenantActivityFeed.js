"use client";

import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  LogIn,
  Eye,
  ShoppingCart,
  Settings2,
  IndianRupee,
  HeartHandshake,
  PowerOff,
  CircleCheck,
  CircleAlert,
  Sparkles,
  ChevronDown,
} from "lucide-react";

import { platformApi } from "./platformApi";

/* =========================================================
   TenantActivityFeed

   One tenant's activity: their interest summary (how often each
   kind of event happened), their login count, and the full
   timeline of what they've been doing in the dashboard. Used in
   both the tenant detail modal and the Analytics page.
========================================================= */

const EVENT_ICONS = {
  login: LogIn,
  page_view: Eye,
  plan_chooser_open: ShoppingCart,
  feature_manage_open: Settings2,
  feature_interest: HeartHandshake,
  dashboard_error: CircleAlert,
  payment_submitted: IndianRupee,
  feature_requested: HeartHandshake,
  feature_deactivated: PowerOff,
  free_plan_activated: CircleCheck,
};

const EVENT_COLORS = {
  login: "bg-success-surface text-success",
  page_view: "bg-muted text-muted-foreground",
  plan_chooser_open: "bg-primary/5 text-primary",
  feature_manage_open: "bg-violet-50 text-violet-700",
  feature_interest: "bg-fuchsia-50 text-fuchsia-700",
  dashboard_error: "bg-danger-surface text-danger",
  payment_submitted: "bg-danger-surface text-danger",
  feature_requested: "bg-fuchsia-50 text-fuchsia-700",
  feature_deactivated: "bg-warning-surface text-warning",
  free_plan_activated: "bg-sky-50 text-sky-700",
};

const INTEREST_TYPES = [
  "plan_chooser_open",
  "feature_manage_open",
  "feature_interest",
  "payment_submitted",
  "feature_requested",
  "feature_deactivated",
  "free_plan_activated",
];

function formatTime(value) {
  if (!value) return "";

  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

function prettyDetail(eventType, detail) {
  if (!detail || typeof detail !== "object") return null;

  if (eventType === "feature_requested" && Array.isArray(detail.featureKeys)) {
    return detail.featureKeys.length
      ? `Requested: ${detail.featureKeys.join(", ")}`
      : "Feature payment submitted";
  }

  if (eventType === "feature_deactivated" && detail.key) {
    return `Feature: ${detail.key}`;
  }

  if ((eventType === "feature_interest" || eventType === "feature_manage_open") && detail.featureKey) {
    return `Feature: ${detail.featureKey}`;
  }

  if (eventType === "dashboard_error" && detail.message) {
    return detail.message;
  }

  if (detail.planName) {
    const parts = [detail.planName];

    if (detail.amount)
      parts.push(`₹${Number(detail.amount).toLocaleString("en-IN")}`);

    return parts.join(" · ");
  }

  return null;
}

export default function TenantActivityFeed({
  tenantId,
  compact = false,
  from,
  to,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);

  const mounted = useRef(true);

  const load = useCallback(
    async (nextOffset = 0) => {
      setLoading(true);

      try {
        const result = await platformApi("analytics-tenant-activity", {
          query: {
            tenantId,
            from,
            to,
            limit: 50,
            offset: nextOffset,
          },
        });

        if (!mounted.current) return;

        setError("");

        setData((previous) => {
          if (nextOffset === 0 || !previous) return result;

          return {
            ...result,
            entries: [...(previous.entries || []), ...(result.entries || [])],
          };
        });

        setOffset(nextOffset);
      } catch (loadError) {
        if (mounted.current)
          setError(loadError?.message || "Unable to load activity.");
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [tenantId, from, to],
  );

  useEffect(() => {
    mounted.current = true;

    load(0);

    return () => {
      mounted.current = false;
    };
  }, [load]);

  if (loading && !data) {
    return (
      <div className="py-10 flex justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="py-10 text-center">
        <div className="text-sm text-danger">{error}</div>

        <Button type="button" size="sm" className="mt-3" onClick={() => load(0)}>
          Try Again
        </Button>
      </div>
    );
  }

  const labels = data?.eventLabels || {};

  const summary = (data?.summary || []).filter(
    (item) => !["page_view"].includes(item.eventType),
  );

  const logins =
    (data?.summary || []).find((item) => item.eventType === "login")?.count ||
    0;

  const interestTotal = summary.reduce((total, item) => total + item.count, 0);

  const entries = data?.entries || [];

  const hasMore = (data?.total || 0) > (data?.entries?.length || 0);

  return (
    <div className="space-y-4">
      {/* Interest summary */}
      <div className="rounded-xl bg-muted p-4">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-primary" />

          <span className="text-sm font-semibold text-foreground">
            Feature interest
          </span>

          <span className="ml-auto text-xs text-muted-foreground">
            {logins > 0 && `${logins} sign-in${logins === 1 ? "" : "s"}`}
            {logins > 0 && interestTotal > 0 && " · "}
            {interestTotal > 0 &&
              `${interestTotal} interest action${interestTotal === 1 ? "" : "s"}`}
            {logins === 0 && interestTotal === 0 && "No activity yet"}
          </span>
        </div>

        {summary.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No sign-ins or feature interest recorded yet.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {summary.map((item) => (
              <span
                key={item.eventType}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${ EVENT_COLORS[item.eventType] || "bg-muted text-muted-foreground" }`}
              >
                {labels[item.eventType] || item.eventType}

                <span className="font-bold">{item.count}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Timeline */}
      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Nothing recorded yet - once this tenant signs in and explores the
          dashboard, their activity shows up here.
        </div>
      ) : (
        <div className={compact ? "space-y-2" : "space-y-1"}>
          {entries.map((entry) => {
            const Icon = EVENT_ICONS[entry.eventType] || Sparkles;

            const detailText = prettyDetail(entry.eventType, entry.detail);

            return (
              <div
                key={entry.id}
                className="flex items-start gap-3 rounded-xl px-2 py-2.5 hover:bg-muted"
              >
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${ EVENT_COLORS[entry.eventType] || "bg-muted text-muted-foreground" }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-foreground">
                    {labels[entry.eventType] || entry.eventType}
                  </div>

                  {(detailText || entry.pagePath || entry.actorName) && (
                    <div className="mt-0.5 text-xs text-muted-foreground truncate">
                      {detailText ||
                        (entry.pagePath
                          ? `On ${entry.pagePath}`
                          : entry.actorName)}
                    </div>
                  )}
                </div>

                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatTime(entry.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => load(offset + 50)} disabled={loading}>
          {loading ? (
            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
          Load more ({data.total - entries.length} remaining)
        </Button>
      )}
    </div>
  );
}
