"use client";

import { Check, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { inr, formatDate } from "./feature-utils";

export function RequestStatus({
  checkoutRequestMeta,
  pendingRequest,
  checkoutRequestFeatures,
  setFeatureTab,
  checkoutRequestStatus,
  setActiveCategory,
  setSearchQuery,
  closeCheckout,
}) {
  return (
    <Card
      className={`mx-auto w-full max-w-2xl overflow-hidden shadow-lg ${checkoutRequestMeta.palette}`}
    >
      <div className="p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <span
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${checkoutRequestMeta.iconPalette}`}
          >
            <checkoutRequestMeta.icon className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <span
              className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${checkoutRequestMeta.statusPalette}`}
            >
              {checkoutRequestMeta.label}
            </span>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {checkoutRequestMeta.title}
            </h2>
            <p className="mt-2 text-sm leading-6 opacity-80">
              {checkoutRequestMeta.description}
            </p>
          </div>
          <div className="rounded-2xl border border-current/10 bg-white/70 px-4 py-3 sm:text-right">
            <p className="text-xs font-medium opacity-70">
              Amount paid
            </p>
            <p className="mt-1 text-xl font-extrabold">
              {inr(pendingRequest.amount)}
            </p>
          </div>
        </div>

        <div className="mt-7 rounded-2xl border border-current/10 bg-white/75 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold">
              Features in this request
            </h3>
            <span className="text-xs font-medium opacity-70">
              {checkoutRequestFeatures.length}{" "}
              {checkoutRequestFeatures.length === 1
                ? "feature"
                : "features"}
            </span>
          </div>
          <ul className="mt-3 divide-y divide-current/10">
            {checkoutRequestFeatures.map((label) => (
              <li
                key={label}
                className="flex items-center gap-3 py-3 text-sm font-semibold"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="min-w-0 flex-1">{label}</span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${checkoutRequestMeta.statusPalette}`}
                >
                  {checkoutRequestMeta.label}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs opacity-70">
            Submitted{" "}
            {formatDate(pendingRequest.submittedAt)}
          </p>
          <Button
            type="button"
            onClick={() => {
              setFeatureTab(
                checkoutRequestStatus === "pending"
                  ? "awaiting"
                  : "discover",
              );
              setActiveCategory("all");
              setSearchQuery("");
              closeCheckout();
            }}
          >
            {checkoutRequestStatus === "pending"
              ? "View awaiting features"
              : "Back to features"}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
