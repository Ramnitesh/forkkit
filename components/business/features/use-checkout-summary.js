"use client";

import { useMemo } from "react";
import { Check, X, Clock3 } from "lucide-react";

export function useCheckoutSummary({ selected, byKey, pendingRequest, coupon }) {
  const selectedFeatures = useMemo(
    () => selected.map((key) => byKey[key]).filter(Boolean),
    [selected, byKey],
  );

  const checkoutRequestStatus = String(
    pendingRequest?.status || "pending",
  ).toLowerCase();

  const checkoutRequestMeta = pendingRequest
    ? checkoutRequestStatus === "approved"
      ? {
          title: "Your features are approved",
          label: "Approved",
          description:
            "Your request has been approved. The features are being made available to your business.",
          icon: Check,
          palette: "border-emerald-200 bg-emerald-50 text-emerald-950",
          iconPalette: "bg-emerald-100 text-emerald-700",
          statusPalette: "bg-emerald-100 text-emerald-800",
        }
      : checkoutRequestStatus === "rejected"
        ? {
            title: "Your request needs attention",
            label: "Request declined",
            description:
              pendingRequest.rejectionReason ||
              "Your request was declined. Please contact support for help.",
            icon: X,
            palette: "border-rose-200 bg-rose-50 text-rose-950",
            iconPalette: "bg-rose-100 text-rose-700",
            statusPalette: "bg-rose-100 text-rose-800",
          }
        : {
            title: "Payment received",
            label: "Awaiting confirmation",
            description:
              "Your payment was verified. The features below will be activated after a quick review.",
            icon: Clock3,
            palette: "border-amber-200 bg-amber-50 text-amber-950",
            iconPalette: "bg-amber-100 text-amber-700",
            statusPalette: "bg-amber-100 text-amber-800",
          }
    : null;

  const checkoutRequestFeatures = pendingRequest
    ? pendingRequest.featureLabels?.length
      ? pendingRequest.featureLabels
      : pendingRequest.featureKeys || []
    : [];

  /*
   * The total is computed from the prices the catalog sent, and the
   * server recomputes it anyway before recording anything - this number
   * is for the tenant to check, not the authority.
   */
  const total = selectedFeatures.reduce(
    (sum, feature) => sum + Number(feature.yearlyPrice || 0),
    0,
  );

  /* What the tenant owes after an applied coupon code. Display only -
     the server recomputes the same figure from the catalog. */
  const payable = coupon ? Number(coupon.amount || 0) : total;

  return {
    selectedFeatures,
    checkoutRequestStatus,
    checkoutRequestMeta,
    checkoutRequestFeatures,
    total,
    payable,
  };
}
