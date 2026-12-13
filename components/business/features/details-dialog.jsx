"use client";

import { Sparkles, Check } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ICONS } from "./icons";
import { getFeatureMessaging } from "./messaging";
import { inr, getFeatureGuide } from "./feature-utils";
import { FeaturePreview } from "./feature-preview";
import { DetailsValue } from "./details-value";
import { DetailsExample } from "./details-example";

export function DetailsDialog({
  detailsFeature,
  closeDetails,
  pendingRequest,
  setManageKey,
  setDetailsFeature,
  toggleSelect,
  selected,
}) {
  return (
    <Dialog
      open={Boolean(detailsFeature)}
      onOpenChange={(open) => {
        if (!open) closeDetails();
      }}
    >
      {detailsFeature && (
        <DialogContent className="max-h-[92vh] w-[calc(100%_-_1rem)] overflow-y-auto rounded-2xl border-slate-200 p-4 shadow-2xl sm:max-w-2xl sm:p-6">
          <DialogHeader className="pr-8 text-left">
            <div className="mb-2 flex items-center gap-3">
              {(() => {
                const Icon = ICONS[detailsFeature.icon] || Sparkles;
                return (
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                );
              })()}
              <div>
                <DialogTitle className="text-lg leading-snug sm:text-xl">
                  {getFeatureMessaging(detailsFeature).title}
                </DialogTitle>
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  {detailsFeature.label}
                </p>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <p className="text-sm font-extrabold text-primary">
                    {Number(detailsFeature.yearlyPrice || 0) <= 0
                      ? "Free for life"
                      : `${inr(detailsFeature.yearlyPrice)} / year`}
                  </p>
                  {Number(detailsFeature.yearlyPrice || 0) > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {inr(Number(detailsFeature.yearlyPrice || 0) / 12)} /
                      month, billed yearly
                    </p>
                  )}
                </div>
              </div>
            </div>
            <DialogDescription className="text-sm leading-6">
              {getFeatureMessaging(detailsFeature).benefit} Understand the
              business problem it solves, how it works, and what is included
              before you add it.
            </DialogDescription>
          </DialogHeader>

          <section>
            <h3 className="text-sm font-bold">What’s included</h3>
            <ul className="mt-2 space-y-2">
              {getFeatureGuide(detailsFeature).includes.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-sm leading-5 text-slate-700"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <FeaturePreview detailsFeature={detailsFeature} />

          <DetailsValue detailsFeature={detailsFeature} />

          <DetailsExample
            detailsFeature={detailsFeature}
            pendingRequest={pendingRequest}
            closeDetails={closeDetails}
            setManageKey={setManageKey}
            setDetailsFeature={setDetailsFeature}
            toggleSelect={toggleSelect}
            selected={selected}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}
