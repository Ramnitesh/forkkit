"use client";

import OverviewKpis from "@/components/platform/analytics/overview-kpis";
import SignupFunnel from "@/components/platform/analytics/signup-funnel";
import FocusCard from "@/components/platform/analytics/focus-card";
import NeedsAttention from "@/components/platform/analytics/needs-attention";
import TrafficTabs from "@/components/platform/analytics/traffic-tabs";
import DailyChart from "@/components/platform/analytics/daily-chart";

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

      {/* Chart */}
      <DailyChart
        chartData={chartData}
        loading={loading}
        maxViews={maxViews}
      />

      <TrafficTabs
        traffic={traffic}
        topStores={topStores}
        topPages={topPages}
        templates={templates}
        topCountries={topCountries}
        sourceConversion={sourceConversion}
        attention={attention}
      />
    </>
  );
}
