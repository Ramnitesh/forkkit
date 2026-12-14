"use client";

import { Button } from "@/components/ui/button";

export default function FocusCard({
  topSource,
  topPages,
  signupStarts,
  signupCompletionRate,
  handleTrafficViewChange,
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What to focus on</p>
      <h3 className="mt-1 text-lg font-bold text-foreground">Traffic quality and next step</h3>
      <div className="mt-4 space-y-3 text-sm">
        <div className="rounded-xl bg-muted p-3 text-foreground">
          <span className="font-semibold text-foreground">Best source: </span>
          {topSource
            ? `${topSource.source} brought ${topSource.visitors} unique visitor${topSource.visitors === 1 ? "" : "s"}${topSource.campaign ? ` via ${topSource.campaign}` : ""}.`
            : "Source data will appear after visitors arrive from a referrer or UTM campaign."}
        </div>
        <div className="rounded-xl bg-muted p-3 text-foreground">
          <span className="font-semibold text-foreground">Interest: </span>
          {topPages.length
            ? `${topPages[0].path} is the most opened page with ${topPages[0].views} views.`
            : "Page interest will appear after traffic is recorded."}
        </div>
        <div className="rounded-xl bg-warning-surface p-3 text-warning">
          <span className="font-semibold">Recommended action: </span>
          {signupStarts > 0 && signupCompletionRate < 50
            ? "Review OTP delivery and signup steps—less than half of starters have completed."
            : topSource
              ? "Use the same UTM campaign/source pattern in your next promotion so results stay comparable."
              : "Add UTM links to ads, Instagram, WhatsApp, and partner links to see exactly what drives signups."}
        </div>
        <Button type="button" className="h-auto w-full whitespace-normal py-2.5" onClick={() => handleTrafficViewChange("visitors")}>
          Open visitor journeys and see where people stopped
        </Button>
      </div>
    </section>
  );
}
