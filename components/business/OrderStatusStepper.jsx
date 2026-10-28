"use client";

import { Check, Clock, ChefHat, Bell, Truck, CheckCircle2, XCircle } from "lucide-react";
import { getOrderStatusLabel } from "@/lib/order-status";
import {
  kindForMode,
  getStatusLabel,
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

export default function OrderStatusStepper({ status, mode, className = "", onClick, clickable = false, config = null }) {
  const s = String(status || "").toLowerCase();
  const m = String(mode || "").toLowerCase();

  /*
   * Labels come from the tenant's resolved status workflow when one is
   * passed in (lib/order-status-config.js) - a salon says "In service"
   * where a restaurant says "Preparing". Without a config this stays a
   * plain canonical stepper, so every existing call keeps working.
   */
  const kind = kindForMode(m);

  const labelFor = (step) =>
    getStatusLabel(config, kind, step) || getOrderStatusLabel(step);

  let steps = ["pending", "confirmed", "preparing", "ready"];
  if (m === "delivery") {
    steps = ["pending", "confirmed", "preparing", "ready", "in_transit", "delivered"];
  }

  const allSteps = [...steps, "completed"];
  if (s === "cancelled") {
    return (
      <div className={`flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 ${className}`}>
        <XCircle className="h-4 w-4 text-rose-600" />
        <span className="text-xs font-semibold text-rose-700">{labelFor("cancelled")}</span>
      </div>
    );
  }

  const currentIndex = allSteps.indexOf(s);

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className} ${clickable ? 'cursor-pointer' : ''}`} onClick={onClick}>
      {allSteps.map((step, idx) => {
        const Icon = STEP_ICONS[step] || Clock;
        const isActive = idx <= currentIndex && currentIndex >= 0;
        const isCurrent = step === s;

        return (
          <div key={step} className="flex items-center gap-1">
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
              <span>{labelFor(step)}</span>
            </div>
            {idx < allSteps.length - 1 && (
              <div
                className={`h-px w-4 ${
                  idx < currentIndex ? "bg-emerald-400" : "bg-slate-200"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
