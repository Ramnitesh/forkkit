"use client";

import {
  Check,
  Clock,
  ChefHat,
  Bell,
  Truck,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { getOrderStatusLabel } from "@/lib/order-status";
import {
  canonicalStatusKey,
  kindForMode,
  getStatusLabel,
  statusOptionsForKind,
} from "@/lib/order-status-config";

const STEP_ICONS = {
  pending: Clock,
  confirmed: Check,
  preparing: ChefHat,
  ready: Bell,
  in_transit: Truck,
  delivered: CheckCircle2,
  completed: CheckCircle2,
  cancelled: XCircle,
};

const CANONICAL_STEPS = ["pending", "confirmed", "preparing", "ready"];
const DELIVERY_STEPS = [
  ...CANONICAL_STEPS,
  "in_transit",
  "delivered",
];

export default function OrderStatusStepper({
  status,
  mode,
  kind: kindProp = null,
  className = "",
  onClick,
  clickable = false,
  config = null,
}) {
  const m = String(mode || "")
    .trim()
    .toLowerCase();
  /*
   * `kind` lets a caller pin the workflow when the mode alone is not the
   * answer - the POS is always the order register, even when the record
   * opened there is an appointment/booking.
   *
   * The enabled workflow is the only gate. The record mode does not hide
   * delivery steps: owners can move any record through every step they left
   * visible in Settings, and hide unused steps there instead.
   */
  const kind = kindProp || kindForMode(m);

  /*
   * Labels come from the tenant's resolved status workflow when one is
   * passed in (lib/order-status-config.js) - a salon says "In service"
   * where a restaurant says "Preparing". Without a config this stays a
   * plain canonical stepper, so every existing call keeps working.
   */
  const labelFor = (step) =>
    getStatusLabel(config, kind, step) || getOrderStatusLabel(step);

  /*
   * The register follows the SAME enabled / reordered / renamed steps the
   * tenant configured in Settings. The canonical rail is only a first-paint
   * fallback for callers that have not resolved a config yet.
   */
  const fallbackSteps = kind === "orders" ? DELIVERY_STEPS : CANONICAL_STEPS;
  const configuredSteps =
    statusOptionsForKind(config, kind, { includeTerminal: false }) ||
    fallbackSteps.map((value) => ({ value }));

  const steps = [
    ...configuredSteps,
    { value: "completed", label: labelFor("completed") },
  ];

  const normalized = canonicalStatusKey(status);

  if (normalized === "cancelled") {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 ${className}`}
      >
        <XCircle className="h-4 w-4 text-rose-600" />
        <span className="text-xs font-semibold text-rose-700">
          {labelFor("cancelled")}
        </span>
      </div>
    );
  }

  const currentIndex = steps.findIndex((step) => step.value === normalized);
  const hiddenCurrent =
    Boolean(normalized) && currentIndex === -1 && normalized !== "cancelled";
  const CurrentIcon = STEP_ICONS[normalized] || Clock;

  return (
    <div
      className={`flex flex-wrap items-center gap-1 ${className} ${clickable ? "cursor-pointer" : ""}`}
      onClick={onClick}
    >
      {steps.map((step, idx) => {
        const Icon = STEP_ICONS[step.value] || Clock;
        const isActive = currentIndex >= 0 && idx <= currentIndex;
        const isCurrent = step.value === normalized;

        return (
          <div key={step.value} className="flex items-center gap-1">
            <div
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                isCurrent
                  ? "bg-orange-500 text-white shadow-sm"
                  : isActive
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-400"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{labelFor(step.value)}</span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={`h-px w-4 ${
                  idx < currentIndex ? "bg-emerald-400" : "bg-slate-200"
                }`}
              />
            )}
          </div>
        );
      })}

      {/*
       * A status raised under a step the owner has since hidden still has to
       * be legible. It is shown as the current pill after the rail instead of
       * silently lighting up every step (which would claim progress through
       * statuses this record never had).
       */}
      {hiddenCurrent && (
        <div
          className="flex items-center gap-1"
          title="Current status is not part of the visible workflow"
        >
          <div className="h-px w-4 bg-slate-200" />
          <div className="flex items-center gap-1.5 rounded-full bg-orange-500 px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm">
            <CurrentIcon className="h-3 w-3" />
            <span>{labelFor(status)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
