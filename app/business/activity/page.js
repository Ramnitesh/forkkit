"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity as ActivityIcon,
  Loader2,
  LogIn,
  ShieldAlert,
  Users,
  Eye,
  MousePointerClick,
  Crown,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import StatCard from "@/components/common/stat-card";
import FilterChips from "@/components/common/filter-chips";
import ListSkeleton from "@/components/common/list-skeleton";
import { FailedTable, LoginsTable, PagesTable, SourcesTable, VisitorsTable } from "@/components/business/activity/activity-tables";

const RANGES = [
  { value: 1, label: "Today" },
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const TONE_BORDERS = { warn: "border-warning/40 bg-warning-surface" };

function Kpi({ icon, label, value, sub, tone }) {
  return <StatCard large icon={icon} label={label} value={value} hint={sub} className={TONE_BORDERS[tone]} />;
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
          <Button variant="primary" className="mt-5">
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
          <FilterChips
            label="Date range"
            value={days}
            onChange={setDays}
            options={RANGES.map((range) => [range.value, range.label])}
            className="flex-1 sm:flex-none"
          />
        </div>
      </div>

      {loading && !data ? (
        <ListSkeleton />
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

          <Tabs defaultValue="logins">
            <TabsList aria-label="Activity" className="flex h-auto w-full justify-start overflow-x-auto sm:inline-flex sm:w-auto">
              {[
                ["logins", "Logins", LogIn],
                ["failed", "Failed attempts", ShieldAlert],
                ["visitors", "Visitors", Eye],
                ["pages", "Top pages", MousePointerClick],
                ["sources", "Top sources", ActivityIcon],
              ].map(([value, label, Icon]) => (
                <TabsTrigger key={value} value={value} className="shrink-0 gap-1.5 text-xs sm:text-sm">
                  <Icon className="h-4 w-4" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="logins" className="mt-3">
              <LoginsTable rows={recentLogins} />
            </TabsContent>
            <TabsContent value="failed" className="mt-3">
              <FailedTable rows={failedAttempts} />
            </TabsContent>
            <TabsContent value="visitors" className="mt-3">
              <VisitorsTable rows={recentVisitors} />
            </TabsContent>
            <TabsContent value="pages" className="mt-3">
              <PagesTable rows={topPages} />
            </TabsContent>
            <TabsContent value="sources" className="mt-3">
              <SourcesTable rows={topReferrers} />
            </TabsContent>
          </Tabs>

          <p className="text-center text-xs text-muted-foreground">
            Login and visit logs are kept for 90 days.
          </p>
        </>
      )}
    </div>
  );
}
