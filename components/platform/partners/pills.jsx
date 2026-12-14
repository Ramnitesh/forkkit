"use client";

/* Money formatting and status pills used across the partner tabs. */

import StatusBadge, { statusTone } from "@/components/common/status-badge";

export function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/* Statuses whose colour means something different in the money tabs. */
const MONEY_TONES = { qualified: "info", approved: "info", payable: "primary", reversed: "danger" };

export function Pill({ status, money = false }) {
  return (
    <StatusBadge tone={(money && MONEY_TONES[status]) || statusTone(status)} className="capitalize">
      {String(status || "").replace("_", " ")}
    </StatusBadge>
  );
}
