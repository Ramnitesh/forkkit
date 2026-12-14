"use client";

import { useState } from "react";
import { BellOff, X } from "lucide-react";

/*
 * Nothing checks the server on a timer, so a device without web push neither
 * rings nor updates by itself. Say so, instead of leaving someone waiting.
 */
const REASONS = {
  default: "Turn them on to hear new orders.",
  denied: "Notifications are blocked in your browser or device settings.",
  unsupported:
    "This browser does not support them. On iPhone, use the Home Screen app.",
  unconfigured: "They are not set up on the server yet.",
  unavailable: "They are not available for your account.",
  error: "They could not be turned on. Reload the page to try again.",
};

export default function AlertsOffNotice({ push }) {
  const [dismissed, setDismissed] = useState(false);
  const { pushState, pushPublicKey, setPushPromptOpen } = push;
  const reason = REASONS[pushState];

  if (!reason || dismissed) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900"
    >
      <BellOff className="h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="font-semibold">
          Live alerts are off on this device.
        </span>{" "}
        {reason} Open the bell to see new notifications.
      </p>
      {pushState === "default" && pushPublicKey && (
        <button
          type="button"
          onClick={() => setPushPromptOpen(true)}
          className="shrink-0 rounded-md bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground"
        >
          Turn on
        </button>
      )}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        className="shrink-0 rounded-md p-1 hover:bg-amber-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
