"use client";

import { Button } from "@/components/ui/button";

export default function NeedsAttention({
  handleTrafficViewChange,
  signupDropOffs,
  dropOffOwners,
  attention,
  signupFailed,
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Needs attention</p>
          <h3 className="mt-1 text-lg font-bold text-foreground">Problems that need a decision</h3>
          <p className="mt-1 text-sm text-muted-foreground">Only signup drop-offs and actual dashboard errors are shown here.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => handleTrafficViewChange("visitors")}>
          Open journeys
        </Button>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {signupDropOffs > 0 && (
          <div className="rounded-xl border border-warning/20 bg-warning-surface p-4">
            <div className="font-semibold text-warning">{signupDropOffs} signup drop-off{signupDropOffs === 1 ? "" : "s"}</div>
            <p className="mt-1 text-xs leading-5 text-warning">People started signup but did not create a business. Open visitor journeys to see whether they stopped at OTP or verification.</p>
            {dropOffOwners.length > 0 && (
              <div className="mt-2 rounded-lg border border-warning/20 bg-card/80 p-2 text-[11px] text-foreground">
                <div className="font-bold text-warning">{attention.signupDropOffsCount || dropOffOwners.length} owner details</div>
                {dropOffOwners.slice(0, 5).map((owner) => (
                  <div key={owner.visitorId} className="mt-1 flex justify-between gap-2">
                    <span className="min-w-0 truncate">{owner.ownerName || "Unnamed"} · {owner.ownerPhone || "No phone"}</span>
                    <span className="shrink-0 font-semibold text-warning">{owner.step}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {signupFailed > 0 && (
          <div className="rounded-xl border border-danger/20 bg-danger-surface p-4">
            <div className="font-semibold text-danger">{signupFailed} failed signup request{signupFailed === 1 ? "" : "s"}</div>
            <p className="mt-1 text-xs leading-5 text-danger">Review the journey timeline for the affected visitor to identify the failed stage.</p>
          </div>
        )}
        {(attention.tenantErrors || []).slice(0, 3).map((item) => (
          <div key={item.tenantId} className="rounded-xl border border-danger/20 bg-danger-surface p-4">
            <div className="font-semibold text-danger">{item.name}: {item.errors} dashboard error{item.errors === 1 ? "" : "s"}</div>
            <p className="mt-1 text-xs leading-5 text-danger">Last reported on {item.lastPagePath || "an unknown dashboard page"}. Open Tenant activity to investigate.</p>
          </div>
        ))}
        {!signupDropOffs && !signupFailed && !(attention.tenantErrors || []).length && (
          <div className="rounded-xl border border-success/20 bg-success-surface p-4 text-sm text-success">No signup failures or dashboard errors were recorded in this period.</div>
        )}
      </div>
    </section>
  );
}
