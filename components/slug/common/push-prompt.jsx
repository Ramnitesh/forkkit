"use client";

/* Asks the customer to allow browser notifications. */

import { Bell, Loader2 } from "lucide-react";

export function PushPrompt({ inbox }) {
  const {
    notifications,
    pushPublicKey,
    pushState,
    pushBusy,
    pushError,
    enablePushNotifications,
    dismissPushPrompt,
  } = inbox;

  return (
    <div
      className="fixed inset-0 z-[300] grid place-items-center bg-black/45 p-4"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-push-title"
        className="w-full max-w-sm rounded-2xl bg-white p-5 text-neutral-900 shadow-2xl"
      >
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-violet-100 text-violet-700">
          <Bell className="h-6 w-6" />
        </div>
        <h2
          id="customer-push-title"
          className="mt-4 text-center text-lg font-bold"
        >
          Get order updates on your phone
        </h2>
        <p className="mt-2 text-center text-sm leading-relaxed text-neutral-600">
          Allow notifications for order status, booking, payment and
          delivery updates—even when this store is not open.
        </p>
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          On iPhone or iPad, add this store to your Home Screen and open it
          there to receive notifications while the screen is locked.
        </p>
        {pushError && (
          <p
            role="alert"
            className="mt-3 text-center text-xs text-rose-600"
          >
            {pushError}
          </p>
        )}
        {pushState === "unconfigured" && (
          <p
            role="alert"
            className="mt-3 text-center text-xs text-rose-600"
          >
            Background lock-screen alerts are not configured on the website
            server. You can still enable notifications while the store is
            open.
          </p>
        )}
        <button
          type="button"
          disabled={pushBusy}
          onClick={enablePushNotifications}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {pushBusy && <Loader2 className="h-4 w-4 animate-spin" />}
          {pushBusy
            ? "Enabling…"
            : pushPublicKey
              ? "Allow notifications"
              : "Allow browser notifications"}
        </button>
        <button
          type="button"
          disabled={pushBusy}
          onClick={dismissPushPrompt}
          className="mt-2 w-full rounded-xl px-4 py-2.5 text-sm font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          Maybe later
        </button>
      </section>
    </div>
  );
}
