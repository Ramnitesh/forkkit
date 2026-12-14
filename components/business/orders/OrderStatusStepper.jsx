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
import { cn } from "@/lib/utils";
import { getOrderStatusLabel } from "@/lib/orders/order-status";
import {
  canonicalStatusKey,
  kindForMode,
  getStatusLabel,
  statusOptionsForKind,
} from "@/lib/orders/order-status-config";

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

const STEP_CURRENT = {
  pending: "bg-amber-500 text-white shadow-sm",
  confirmed: "bg-sky-500 text-white shadow-sm",
  preparing: "bg-violet-500 text-white shadow-sm",
  ready: "bg-teal-500 text-white shadow-sm",
  in_transit: "bg-indigo-500 text-white shadow-sm",
  delivered: "bg-green-500 text-white shadow-sm",
  completed: "bg-emerald-500 text-white shadow-sm",
  cancelled: "bg-red-500 text-white shadow-sm",
};

const STEP_DONE = {
  pending: "bg-amber-100 text-amber-700",
  confirmed: "bg-sky-100 text-sky-700",
  preparing: "bg-violet-100 text-violet-700",
  ready: "bg-teal-100 text-teal-700",
  in_transit: "bg-indigo-100 text-indigo-700",
  delivered: "bg-green-100 text-green-700",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-red-100 text-red-700",
};

const STEP_LINE = {
  pending: "bg-amber-300",
  confirmed: "bg-sky-300",
  preparing: "bg-violet-300",
  ready: "bg-teal-300",
  in_transit: "bg-indigo-300",
  delivered: "bg-green-300",
  completed: "bg-emerald-300",
  cancelled: "bg-red-300",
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
  onStepClick,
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
   * passed in (lib/orders/order-status-config.js) - a salon says "In service"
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
        className={cn(
          "flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2",
          className
        )}
      >
        <XCircle className="h-4 w-4 text-red-600" />
        <span className="text-xs font-semibold text-red-700">
          {labelFor("cancelled")}
        </span>
      </div>
    );
  }

  const currentIndex = steps.findIndex((step) => step.value === normalized);
  const hiddenCurrent =
    Boolean(normalized) && currentIndex === -1 && normalized !== "cancelled";
  const CurrentIcon = STEP_ICONS[normalized] || Clock;
  const canPickStep = typeof onStepClick === "function";
  const StepPill = canPickStep ? "button" : "div";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1",
        className,
        clickable && "cursor-pointer"
      )}
      onClick={onClick}
    >
      {steps.map((step, idx) => {
        const stepKey = canonicalStatusKey(step.value) || step.value;
        const Icon = STEP_ICONS[stepKey] || Clock;
        const isActive = currentIndex >= 0 && idx <= currentIndex;
        const isCurrent = step.value === normalized || stepKey === normalized;

        return (
          <div key={step.value} className="flex items-center gap-1">
            <StepPill
              {...(canPickStep
                ? {
                    type: "button",
                    "aria-pressed": isCurrent,
                    onClick: (event) => {
                      event.stopPropagation();
                      onStepClick(step.value);
                    },
                  }
                : {})}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold transition",
                isCurrent
                  ? STEP_CURRENT[stepKey] || "bg-primary text-primary-foreground shadow-sm"
                  : isActive
                    ? STEP_DONE[stepKey] || "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-400",
                canPickStep &&
                  "cursor-pointer hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              )}
            >
              <Icon className="h-3 w-3" />
              <span>{labelFor(step.value)}</span>
            </StepPill>
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  "h-px w-4",
                  idx < currentIndex
                    ? STEP_LINE[stepKey] || "bg-emerald-400"
                    : "bg-slate-200"
                )}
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
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-sm",
              STEP_CURRENT[normalized] || "bg-primary text-primary-foreground"
            )}
          >
            <CurrentIcon className="h-3 w-3" />
            <span>{labelFor(status)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
