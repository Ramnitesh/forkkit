"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity as ActivityIcon,
  Loader2,
  LogIn,
  RefreshCcw,
  ShieldAlert,
  Users,
  Eye,
  MousePointerClick,
  Crown,
  Monitor,
  Smartphone,
  Tablet,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { featureUpgradeHref } from "@/lib/feature-upgrade";

const RANGES = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

function fmt(value) {
  if (!value) return "-";

  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function shortHost(value) {
  if (!value) return "Direct / none";

  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return String(value).slice(0, 40);
  }
}

function DeviceIcon({ device }) {
  const cls = "h-3.5 w-3.5";

  if (device === "mobile") return <Smartphone className={cls} />;
  if (device === "tablet") return <Tablet className={cls} />;

  return <Monitor className={cls} />;
}

function Kpi({ icon: Icon, label, value, sub, tone = "neutral" }) {
  const tones = {
    neutral: "text-neutral-900",
    good: "text-green-600",
    warn: "text-amber-600",
  };

  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground sm:text-xs">
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </div>

      <div className={`mt-2 text-xl font-black sm:text-2xl ${tones[tone] || tones.neutral}`}>
        {value}
      </div>

      {sub ? (
        <div className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">{sub}</div>
      ) : null}
    </Card>
  );
}

function EmptyRow({ children }) {
  return (
    <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
  );
}

export default function BusinessActivityPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [days, setDays] = useState(7);

  const load = useCallback(async (range = days) => {
    setLoading(true);

    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch(`/api/business/activity?days=${range}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 403) {
        setDenied(true);
        setData(null);

        return;
      }

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load activity");

      setDenied(false);
      setData(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  if (denied) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Crown className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Activity</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Login history and storefront traffic are part of the Customers
          module.
        </p>
        <Link href={featureUpgradeHref("customers")}>
          <Button className="mt-5 bg-primary text-primary-foreground">
            <Crown className="mr-2 h-4 w-4" />
            Unlock Customers
          </Button>
        </Link>
      </Card>
    );
  }

  const kpis = data?.kpis || {};

  const recentLogins = data?.recentLogins || [];

  const failedAttempts = data?.failedAttempts || [];

  const recentVisitors = data?.recentVisitors || [];

  const topPages = data?.topPages || [];

  const topReferrers = data?.topReferrers || [];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            Who logged in, who tried, and how customers move through your
            storefront.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="grid w-full grid-cols-3 rounded-lg border border-neutral-200 bg-white p-0.5 sm:flex sm:w-auto">
            {RANGES.map((range) => (
              <button
                key={range.value}
                type="button"
                onClick={() => setDays(range.value)}
                className={`rounded-md px-2.5 py-2 text-xs font-semibold transition sm:px-3 sm:py-1.5 ${days === range.value ? "bg-primary text-primary-foreground" : "text-neutral-600 hover:bg-neutral-100"}`}
              >
                {range.label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-10 w-10 shrink-0 p-0 sm:h-9 sm:w-9"
            onClick={() => load(days)}
            disabled={loading}
            aria-label="Refresh activity"
          >
            <RefreshCcw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
            <Kpi
              icon={LogIn}
              label="Logins"
              value={kpis.logins || 0}
              sub={`${kpis.loginsToday || 0} today`}
              tone="good"
            />
            <Kpi
              icon={ShieldAlert}
              label="Failed attempts"
              value={kpis.failed || 0}
              sub={`${kpis.otpRequested || 0} OTPs requested`}
              tone={kpis.failed ? "warn" : "neutral"}
            />
            <Kpi
              icon={Users}
              label="Customers logged in"
              value={kpis.uniqueCustomers || 0}
              sub="unique in range"
            />
            <Kpi
              icon={Eye}
              label="Storefront visits"
              value={kpis.visits || 0}
              sub={`${kpis.visitsToday || 0} today`}
            />
            <div className="col-span-2 sm:col-span-1">
              <Kpi
                icon={MousePointerClick}
                label="Unique visitors"
                value={kpis.uniqueVisitors || 0}
                sub="devices in range"
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* LOGINS */}
            <Card className="p-4 sm:p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold sm:text-base">
                <LogIn className="h-4 w-4 text-green-600" />
                Recent logins
              </h2>

              {recentLogins.length === 0 ? (
                <EmptyRow>No logins in this range.</EmptyRow>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {recentLogins.map((login) => (
                    <li
                      key={login.id}
                      className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {login.customerName || "Unnamed customer"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {login.phone || "-"}
                        </p>
                      </div>

                      <span className="shrink-0 text-[11px] text-muted-foreground sm:text-xs">
                        {fmt(login.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* FAILED ATTEMPTS */}
            <Card className="p-4 sm:p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold sm:text-base">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                Failed attempts
              </h2>

              {failedAttempts.length === 0 ? (
                <EmptyRow>No failed attempts in this range.</EmptyRow>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {failedAttempts.map((attempt) => (
                    <li
                      key={attempt.id}
                      className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {attempt.phone || "Unknown number"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {attempt.reason || "Verification failed"}
                        </p>
                      </div>

                      <span className="shrink-0 text-[11px] text-muted-foreground sm:text-xs">
                        {fmt(attempt.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* VISITORS */}
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold sm:text-base">
              <Eye className="h-4 w-4" />
              Recent visitors
            </h2>

            {recentVisitors.length === 0 ? (
              <EmptyRow>No storefront visits yet.</EmptyRow>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {recentVisitors.map((visitor) => {
                  const named = Boolean(visitor.customerId);

                  return (
                    <li
                      key={visitor.visitorId}
                      className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="flex min-w-0 items-start gap-2 sm:items-center">
                        <span className="mt-0.5 text-muted-foreground sm:mt-0">
                          <DeviceIcon device={visitor.device} />
                        </span>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {named
                              ? visitor.customerName ||
                                visitor.customerPhone ||
                                "Logged-in customer"
                              : "Anonymous visitor"}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {visitor.path || "/"}
                            {named && visitor.customerPhone
                              ? ` • ${visitor.customerPhone}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 pl-6 text-[11px] text-muted-foreground sm:pl-0 sm:text-xs">
                        {fmt(visitor.createdAt)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* TOP PAGES */}
            <Card className="p-4 sm:p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold sm:text-base">
                <MousePointerClick className="h-4 w-4" />
                Top pages
              </h2>

              {topPages.length === 0 ? (
                <EmptyRow>No page data yet.</EmptyRow>
              ) : (
                <ul className="space-y-2.5">
                  {topPages.map((page) => (
                    <li
                      key={page.path}
                      className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <span className="min-w-0 break-all font-medium sm:truncate sm:break-normal">
                        {page.path}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground sm:text-xs">
                        {page.views} views • {page.visitors} visitors
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* REFERRERS */}
            <Card className="p-4 sm:p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold sm:text-base">
                <ActivityIcon className="h-4 w-4" />
                Top sources
              </h2>

              {topReferrers.length === 0 ? (
                <EmptyRow>No referrer data yet.</EmptyRow>
              ) : (
                <ul className="space-y-2.5">
                  {topReferrers.map((ref) => (
                    <li
                      key={ref.referrer}
                      className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <span className="min-w-0 break-all font-medium sm:truncate sm:break-normal">
                        {shortHost(ref.referrer)}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground sm:text-xs">
                        {ref.hits} visits
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <p className="text-center text-xs text-muted-foreground">
            Login and visit logs are kept for 90 days.
          </p>
        </>
      )}
    </div>
  );
}
