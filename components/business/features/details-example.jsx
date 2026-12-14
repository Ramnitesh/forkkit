"use client";

import { Settings2, Clock3, X, ArrowRight } from "lucide-react";
import { FEATURES } from "@/lib/business/modules";
import { Button } from "@/components/ui/button";
import { replaceTopBackLayer } from "@/lib/business/navigation";
import { getFeatureGuide, getRequirementLabels } from "./feature-utils";

export function DetailsExample({
  detailsFeature,
  pendingRequest,
  closeDetails,
  setManageKey,
  setDetailsFeature,
  toggleSelect,
  selected,
}) {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
        <h3 className="text-sm font-bold">
          How this works in real life
        </h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          {getFeatureGuide(detailsFeature).example}
        </p>
      </section>

      {FEATURES[detailsFeature.key]?.requires && (
        <p className="rounded-xl border bg-slate-50 p-3 text-xs leading-5 text-slate-600">
          <span className="font-bold text-slate-800">
            Before you add it:
          </span>{" "}
          This feature requires{" "}
          {getRequirementLabels(detailsFeature.key).join(" and ")} to be
          active.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-xs leading-5 text-muted-foreground">
          {detailsFeature.state === "active"
            ? "This feature is active on your account."
            : detailsFeature.state === "pending"
              ? "Your payment is awaiting confirmation."
              : detailsFeature.isBase
                ? "Already included with your account."
                : Number(detailsFeature.yearlyPrice || 0) <= 0
                  ? "This feature is free. It isn’t turned on for your account yet."
                  : pendingRequest
                    ? "You can add this feature and pay for it while other features are awaiting confirmation."
                    : "You can review the total and payment details before submitting."}
        </p>
        {detailsFeature.key === "customerLogin" ? (
          <Button variant="outline" onClick={closeDetails}>
            Got it
          </Button>
        ) : detailsFeature.state === "active" ? (
          <Button
            variant="outline"
            onClick={() => {
              replaceTopBackLayer(
                () => setManageKey(""),
                "features-manage",
              );
              setManageKey(detailsFeature.key);
              setDetailsFeature(null);
            }}
          >
            <Settings2 className="mr-1.5 h-4 w-4" />
            Manage feature
          </Button>
        ) : detailsFeature.state === "pending" ? (
          <Button variant="outline" disabled>
            <Clock3 className="mr-1.5 h-4 w-4" />
            Awaiting approval
          </Button>
        ) : (
          <Button
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => {
              toggleSelect(detailsFeature.key);
              closeDetails();
            }}
          >
            {selected.includes(detailsFeature.key) ? (
              <>
                <X className="mr-1.5 h-4 w-4" />
                Remove from request
              </>
            ) : (
              <>
                {Number(detailsFeature.yearlyPrice || 0) <= 0
                  ? "Add for free"
                  : "Add to request"}
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
