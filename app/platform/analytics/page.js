"use client";

import { useEffect, useMemo, useState } from "react";
import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import { shortDate, dateInputValue, defaultDateRange, dayCount } from "@/components/platform/analytics/format";
import useTraffic from "@/components/platform/analytics/use-traffic";
import useVisitors from "@/components/platform/analytics/use-visitors";
import useTenantActivity from "@/components/platform/analytics/use-tenant-activity";
import TabBar from "@/components/platform/analytics/tab-bar";
import DateRangeBar from "@/components/platform/analytics/date-range-bar";
import TrafficViewSwitch from "@/components/platform/analytics/traffic-view-switch";
import TrafficOverview from "@/components/platform/analytics/traffic-overview";
import VisitorDetail from "@/components/platform/analytics/visitor-detail";
import VisitorList from "@/components/platform/analytics/visitor-list";
import TenantList from "@/components/platform/analytics/tenant-list";
import TenantDetail from "@/components/platform/analytics/tenant-detail";

export default function PlatformAnalyticsPage() {
  const [tab, setTab] = useState("traffic");

  const [initialRange] = useState(defaultDateRange);
  const [dateFrom, setDateFrom] = useState(initialRange.from);
  const [dateTo, setDateTo] = useState(initialRange.to);
  const [draftFrom, setDraftFrom] = useState(initialRange.from);
  const [draftTo, setDraftTo] = useState(initialRange.to);
  const days = dayCount(dateFrom, dateTo);
  const [trafficView, setTrafficView] = useState("overview");
  const [error, setError] = useState("");

  const {
    traffic,
    loading,
    refreshing,
    loadTraffic,
  } = useTraffic({ dateFrom, dateTo, setError });
  const {
    visitors,
    visitorTotal,
    visitorOffset,
    visitorQuery,
    setVisitorQuery,
    visitorTerm,
    visitorLoading,
    selectedVisitor,
    setSelectedVisitor,
    visitorViews,
    setVisitorViews,
    visitorViewsTotal,
    visitorViewsOffset,
    visitorViewsLoading,
    loadVisitors,
    handleVisitorSearch,
    openVisitor,
    closeVisitor,
    loadMoreVisitors,
    loadMoreVisitorViews,
  } = useVisitors({ dateFrom, dateTo, setError });
  const {
    searchTerm,
    setSearchTerm,
    appliedSearchTerm,
    tenants,
    recent,
    selectedTenant,
    setSelectedTenant,
    exportingActivity,
    exportNotice,
    loadTenants,
    loadRecent,
    exportTenantActivity,
    handleSearch,
  } = useTenantActivity({ dateFrom, dateTo, setError });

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

  const handleTrafficViewChange = (view) => {
    // Switching to the overview loads it through the effect above. Clicking it
    // while already there changes nothing the effect watches, so reload here.
    if (view === "overview" && trafficView === "overview") loadTraffic(false);

    setTrafficView(view);

    setSelectedVisitor(null);

    setVisitorViews([]);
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

      <TabBar
        setTab={setTab}
        tab={tab}
        traffic={traffic}
        dateFrom={dateFrom}
        dateTo={dateTo}
        selectQuickRange={selectQuickRange}
        days={days}
      />

      <DateRangeBar
        draftFrom={draftFrom}
        draftTo={draftTo}
        setDraftFrom={setDraftFrom}
        setDraftTo={setDraftTo}
        applyDateRange={applyDateRange}
        dateFrom={dateFrom}
        dateTo={dateTo}
      />

      {tab === "traffic" ? (
        <div className="space-y-6">
          {/* Sub-view: aggregate overview, or per-visitor detail */}
          <TrafficViewSwitch
            handleTrafficViewChange={handleTrafficViewChange}
            trafficView={trafficView}
          />

          {trafficView === "overview" ? (
            <>
              <TrafficOverview
                kpis={kpis}
                days={days}
                signupCompleted={signupCompleted}
                signupDropOffs={signupDropOffs}
                signupCompletionRate={signupCompletionRate}
                signupStarts={signupStarts}
                signupFailed={signupFailed}
                topSource={topSource}
                topPages={topPages}
                handleTrafficViewChange={handleTrafficViewChange}
                dropOffOwners={dropOffOwners}
                attention={attention}
                sourceConversion={sourceConversion}
                chartData={chartData}
                loading={loading}
                maxViews={maxViews}
                traffic={traffic}
                topStores={topStores}
                templates={templates}
                topCountries={topCountries}
              />
            </>
          ) : (
            /* ============ VISITORS: UNIQUE VIEWERS ============ */
            <div className="space-y-4">
              {selectedVisitor ? (
                <>
                  <VisitorDetail
                    closeVisitor={closeVisitor}
                    selectedVisitor={selectedVisitor}
                    visitorViewsTotal={visitorViewsTotal}
                    visitorViewsLoading={visitorViewsLoading}
                    visitorViews={visitorViews}
                    visitorViewsOffset={visitorViewsOffset}
                    loadMoreVisitorViews={loadMoreVisitorViews}
                  />
                </>
              ) : (
                <>
                  <VisitorList
                    visitorQuery={visitorQuery}
                    setVisitorQuery={setVisitorQuery}
                    handleVisitorSearch={handleVisitorSearch}
                    visitorTotal={visitorTotal}
                    dateFrom={dateFrom}
                    dateTo={dateTo}
                    visitorLoading={visitorLoading}
                    visitors={visitors}
                    openVisitor={openVisitor}
                    visitorOffset={visitorOffset}
                    loadMoreVisitors={loadMoreVisitors}
                  />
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
              <TenantList
                recent={recent}
                exportTenantActivity={exportTenantActivity}
                exportingActivity={exportingActivity}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                handleSearch={handleSearch}
                tenants={tenants}
                exportNotice={exportNotice}
                loading={loading}
                setSelectedTenant={setSelectedTenant}
              />
            </>
          ) : (
            <>
              <TenantDetail
                setSelectedTenant={setSelectedTenant}
                selectedTenant={selectedTenant}
                dateFrom={dateFrom}
                dateTo={dateTo}
              />
            </>
          )}
        </div>
      )}
    </main>
  );
}
