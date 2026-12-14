"use client";

import OverviewKpis from "@/components/platform/analytics/overview-kpis";
import SignupFunnel from "@/components/platform/analytics/signup-funnel";
import FocusCard from "@/components/platform/analytics/focus-card";
import NeedsAttention from "@/components/platform/analytics/needs-attention";
import SourceConversion from "@/components/platform/analytics/source-conversion";
import FeatureInterest from "@/components/platform/analytics/feature-interest";
import DailyChart from "@/components/platform/analytics/daily-chart";
import DailyTable from "@/components/platform/analytics/daily-table";
import TopStores from "@/components/platform/analytics/top-stores";
import TopPages from "@/components/platform/analytics/top-pages";
import StorefrontTypes from "@/components/platform/analytics/storefront-types";
import TopCountries from "@/components/platform/analytics/top-countries";
import VisitorSources from "@/components/platform/analytics/visitor-sources";
import VisitorSearches from "@/components/platform/analytics/visitor-searches";

export default function TrafficOverview({
  kpis,
  days,
  signupCompleted,
  signupDropOffs,
  signupCompletionRate,
  signupStarts,
  signupFailed,
  topSource,
  topPages,
  handleTrafficViewChange,
  dropOffOwners,
  attention,
  sourceConversion,
  chartData,
  loading,
  maxViews,
  traffic,
  topStores,
  templates,
  topCountries,
}) {
  return (
    <>
      {/* KPI cards */}
      <OverviewKpis
        kpis={kpis}
        days={days}
        signupCompleted={signupCompleted}
        signupDropOffs={signupDropOffs}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <SignupFunnel
          signupCompletionRate={signupCompletionRate}
          signupStarts={signupStarts}
          signupCompleted={signupCompleted}
          signupDropOffs={signupDropOffs}
          signupFailed={signupFailed}
        />

        <FocusCard
          topSource={topSource}
          topPages={topPages}
          signupStarts={signupStarts}
          signupCompletionRate={signupCompletionRate}
          handleTrafficViewChange={handleTrafficViewChange}
        />
      </div>

      <NeedsAttention
        handleTrafficViewChange={handleTrafficViewChange}
        signupDropOffs={signupDropOffs}
        dropOffOwners={dropOffOwners}
        attention={attention}
        signupFailed={signupFailed}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <SourceConversion sourceConversion={sourceConversion} />

        <FeatureInterest attention={attention} />
      </div>

      {/* Chart */}
      <DailyChart
        chartData={chartData}
        loading={loading}
        maxViews={maxViews}
      />

      <DailyTable traffic={traffic} />

      {/* Top stores + pages */}
      <div className="grid gap-6 lg:grid-cols-2">
        <TopStores topStores={topStores} />

        <div className="space-y-6">
          <TopPages topPages={topPages} />

          <StorefrontTypes templates={templates} />
        </div>
      </div>

      {/* Top countries - where the traffic comes from */}
      <div className="grid gap-6 lg:grid-cols-2">
        <TopCountries topCountries={topCountries} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <VisitorSources traffic={traffic} />

        <VisitorSearches traffic={traffic} />
      </div>
    </>
  );
}
