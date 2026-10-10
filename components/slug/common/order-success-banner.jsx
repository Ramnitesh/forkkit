"use client";

import { useState } from "react";

import {
  CalendarClock,
  CircleCheckBig,
  ExternalLink,
  MessageCircle,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import { getReadableTextColor } from "@/lib/utils";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/*
 * Filled in by the moment the order was placed, so a customer reading this
 * later today — tomorrow, next week — sees the time the order actually says,
 * not when they happened to open the page.
 */
const formatWhen = (value) => {
  if (!value) return null;

  const when = new Date(value);

  if (Number.isNaN(when.getTime())) return null;

  return when.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

const MODE_LABELS = {
  pickup: "🏪 Pickup",
  delivery: "🚚 Delivery",
  "dine-in": "🍽️ Dine-in",
  appointment: "📅 Appointment",
};

/**
 * The "that worked" banner on the account page.
 *
 * The confirmation used to be a full-page screen owned by the cart, which put
 * it in competition with the order history: a customer who wanted to see what
 * they had just ordered, or what they had ordered last month, had to choose one
 * or the other. Here it is a card above the Orders list that the customer
 * dismisses, so the history it is announcing is the same list right underneath
 * it.
 *
 * It is not decoration. The WhatsApp button on it is the only way back to the
 * message a customer may not have sent — the store is not told about the order
 * by anything else, and `window.open` was already used to open that tab once
 * before the navigation to here.
 *
 * `kind` discriminates the two things that can be confirmed here. An order has
 * line items and a money total; a booking has a date and a time. Both end up
 * filed in the same history, so they share the banner rather than each needing
 * their own.
 */
export default function OrderSuccessBanner({
  payload,
  primary,
  onDismiss,
  onViewOrders,
}) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || !payload) return null;

  const dismiss = () => {
    setDismissed(true);

    onDismiss?.();
  };

  const isBooking = payload.kind === "booking";

  /*
   * The mode is what the customer chose at checkout. A salon has exactly one
   * (`appointment`) and the flag is the reliable answer, since `mode` on its
   * own is not set for every store.
   */
  const modeLabel = payload.isSalon
    ? MODE_LABELS.appointment
    : MODE_LABELS[payload.mode] || null;

  const when = formatWhen(payload.scheduledAt || payload.placedAt);

  return (
    <div
      role="status"
      className="mb-4 overflow-hidden rounded-2xl bg-white shadow-sm"
    >
      <div
        className="flex items-start gap-3 px-4 py-4 text-white"
        style={{
          background: "linear-gradient(135deg, #0c9a40, #48c268)",
        }}
      >
        <CircleCheckBig className="mt-0.5 h-6 w-6 shrink-0" />

        <div className="min-w-0 flex-1">
          <h2 className="text-base font-black">
            {isBooking ? "Appointment booked! 🎉" : "Order placed! 🎉"}
          </h2>

          <p className="mt-1 text-xs leading-5 opacity-90">
            {isBooking
              ? "Your request is with the store. Send the WhatsApp message to confirm it with them."
              : "The store has your order. Send the WhatsApp message to confirm it with them."}
          </p>
        </div>

        {/*
          Dismissal is the customer's call and has to be reachable without
          reading anything on the card — the card is a confirmation, not a
          dialog, and there is no "ok" to click past it.
        */}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss confirmation"
          className="-mr-1 -mt-1 shrink-0 rounded-full p-1 opacity-80 transition hover:bg-white/20 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 py-3">
        {modeLabel && (
          <span
            className="inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{
              background: `${primary || "#f97316"}15`,
              color: getReadableTextColor(primary, "#ffffff", "#f97316"),
            }}
          >
            {modeLabel}
          </span>
        )}

        {/* ==========================================================
            ORDER — line items
        ========================================================== */}

        {!isBooking && payload.items?.length > 0 && (
          <ul className="mt-3 space-y-2">
            {payload.items.slice(0, 4).map((item, index) => (
              <li
                key={`${item.name}-${index}`}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="font-medium">
                    {item.qty} × {item.name}
                  </span>

                  {item.variantLabel && (
                    <span className="block text-xs text-muted-foreground">
                      {item.variantLabel}
                    </span>
                  )}

                  {Array.isArray(item.addons) && item.addons.length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      + {item.addons.map((addon) => addon.name).join(", ")}
                    </span>
                  )}
                </span>

                <span className="shrink-0 font-semibold">
                  {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
                </span>
              </li>
            ))}

            {payload.items.length > 4 && (
              <li className="text-xs text-muted-foreground">
                + {payload.items.length - 4} more
              </li>
            )}
          </ul>
        )}

        {/* ==========================================================
            BOOKING — when and what
        ========================================================== */}

        {isBooking && (
          <div className="mt-3 space-y-1.5 text-sm">
            {payload.serviceName && (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">For</span>

                <span className="font-medium">
                  {payload.serviceName}

                  {payload.serviceVariant && (
                    <span className="block text-xs text-muted-foreground">
                      {payload.serviceVariant}
                    </span>
                  )}

                  {Array.isArray(payload.serviceAddons) &&
                    payload.serviceAddons.length > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        +{" "}
                        {payload.serviceAddons
                          .map((addon) => addon.name)
                          .join(", ")}
                      </span>
                    )}
                </span>
              </div>
            )}

            {when && (
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" />

                <span className="font-medium">{when}</span>
              </div>
            )}

            {payload.staffName && (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">With</span>

                <span className="font-medium">{payload.staffName}</span>
              </div>
            )}
          </div>
        )}

        {/* ==========================================================
            TOTAL
        ========================================================== */}

        {!isBooking && Number(payload.total) > 0 && (
          <div className="mt-3 flex justify-between border-t pt-3 text-sm">
            <span className="text-muted-foreground">Total</span>

            <span className="text-base font-black">{inr(payload.total)}</span>
          </div>
        )}

        {!isBooking && Number(payload.total) > 0 && when && (
          <p className="mt-2 text-xs text-muted-foreground">Placed {when}</p>
        )}

        {/* ==========================================================
            ACTIONS
        ========================================================== */}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {payload.whatsappUrl && (
            <Button
              type="button"
              onClick={() => {
                window.open(payload.whatsappUrl, "_blank");
              }}
              className="h-11 flex-1 font-bold"
              style={{ background: "#25D366", color: "#ffffff" }}
            >
              <MessageCircle className="mr-2 h-4 w-4" />
              Open WhatsApp
              <ExternalLink className="ml-2 h-3.5 w-3.5" />
            </Button>
          )}

          {/*
            Orders is the tab this banner is already sitting in, so the button
            exists to pull the rest of the history into view under it — the
            confirmation is a summary, and the full list is one tap away.
          */}
          {onViewOrders && (
            <Button
              type="button"
              variant="outline"
              onClick={onViewOrders}
              className="h-11 flex-1 font-semibold"
              style={{
                borderColor: getReadableTextColor(
                  primary,
                  "#ffffff",
                  "#d1d5db",
                ),
                color: getReadableTextColor(primary, "#ffffff", "#111827"),
              }}
            >
              View all orders
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
