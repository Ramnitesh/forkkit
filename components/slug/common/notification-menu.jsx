"use client";

/* The header's bell button and the notification panel it opens. */

import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";

export function NotificationMenu({ slug, inbox, iconButton }) {
  const {
    notificationsOpen,
    setNotificationsOpen,
    notifications,
    unreadNotifications,
    notificationError,
    setNotificationError,
    notificationsRef,
    setPushPromptOpen,
    pushState,
    pushBusy,
    pushError,
    pushTestMessage,
    loadNotifications,
    markNotificationsRead,
    sendPushTest,
  } = inbox;

  return (
    <div className="relative" ref={notificationsRef}>
      <button
        type="button"
        aria-label={
          unreadNotifications
            ? `Notifications, ${unreadNotifications} unread`
            : "Notifications"
        }
        aria-expanded={notificationsOpen}
        aria-controls="storefront-notifications"
        onClick={() => {
          const opening = !notificationsOpen;
          setNotificationsOpen(opening);
          if (opening) loadNotifications();
        }}
        className={`relative ${iconButton}`}
      >
        <Bell className="h-5 w-5" />
        {unreadNotifications > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadNotifications > 99 ? "99+" : unreadNotifications}
          </span>
        )}
      </button>

      {notificationsOpen && (
        <section
          id="storefront-notifications"
          aria-label="Order notifications"
          className="absolute right-0 top-full z-[150] mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold">Notifications</h2>
              <p className="text-[11px] text-neutral-500">
                Updates about your orders and bookings
              </p>
            </div>
            {unreadNotifications > 0 && (
              <button
                type="button"
                onClick={() =>
                  markNotificationsRead().catch((error) =>
                    setNotificationError(error.message),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {notificationError && (
            <p role="alert" className="px-4 py-3 text-xs text-rose-600">
              {notificationError}
            </p>
          )}
          {pushError && (
            <p role="alert" className="px-4 py-3 text-xs text-rose-600">
              {pushError}
            </p>
          )}

          {["default", "error", "unconfigured"].includes(pushState) && (
            <div className="border-b border-neutral-100 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setPushPromptOpen(true)}
                className="text-xs font-semibold text-violet-700 hover:text-violet-900"
              >
                {pushState === "error"
                  ? "Retry browser notification setup"
                  : "Enable browser notifications"}
              </button>
            </div>
          )}
          {pushState === "unconfigured" && (
            <p className="border-b border-neutral-100 px-4 py-2.5 text-[11px] leading-relaxed text-amber-700">
              Background alerts need push configuration on the website
              server. Foreground browser alerts can still work.
            </p>
          )}
          {pushState === "denied" && (
            <p className="border-b border-neutral-100 px-4 py-2.5 text-[11px] leading-relaxed text-neutral-500">
              Browser alerts are blocked. Allow notifications for this
              site in your browser or phone settings.
            </p>
          )}
          {["enabled", "permission-granted"].includes(pushState) && (
            <div className="border-b border-neutral-100 px-4 py-2.5">
              <button
                type="button"
                disabled={pushBusy}
                onClick={sendPushTest}
                className="text-xs font-semibold disabled:opacity-60 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              >
                {pushBusy ? "Sending test…" : "Send test notification"}
              </button>
              {pushTestMessage && (
                <p
                  role="status"
                  className="mt-1 text-[11px] text-emerald-700"
                >
                  {pushTestMessage}
                </p>
              )}
              {pushState === "permission-granted" && (
                <p className="mt-1 text-[11px] text-amber-700">
                  Background push is not configured for this website.
                </p>
              )}
              {pushError && (
                <p
                  role="alert"
                  className="mt-1 text-[11px] text-rose-600"
                >
                  {pushError}
                </p>
              )}
            </div>
          )}

          <div className="max-h-[min(65vh,24rem)] overflow-y-auto">
            {notifications.length
              ? notifications.map((notification) => (
                  <Link
                    key={notification.id}
                    href={getTenantUrl(
                      slug,
                      notification.link ||
                        `/account/order/${notification.orderId}`,
                    )}
                    onClick={() => {
                      if (!notification.read) {
                        markNotificationsRead([notification.id]).catch(
                          (error) =>
                            setNotificationError(error.message),
                        );
                      }
                      setNotificationsOpen(false);
                    }}
                    className={`block border-b border-neutral-100 px-4 py-3 transition hover:bg-neutral-50 ${notification.read ? "" : "bg-violet-50/60"}`}
                  >
                    <span className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                          notification.type === "payment"
                            ? "bg-emerald-100 text-emerald-700"
                            : notification.type === "cancellation"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-violet-100 text-violet-700"
                        }`}
                      >
                        <Bell className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold text-neutral-900">
                          {notification.title}
                        </span>
                        {notification.body && (
                          <span className="mt-0.5 block text-xs leading-relaxed text-neutral-600">
                            {notification.body}
                          </span>
                        )}
                        <span className="mt-1 block text-[10px] text-neutral-400">
                          {new Date(
                            notification.createdAt,
                          ).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </span>
                      {!notification.read && (
                        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-violet-500" />
                      )}
                    </span>
                  </Link>
                ))
              : !notificationError && (
                  <div className="px-4 py-8 text-center">
                    <Bell className="mx-auto h-6 w-6 text-neutral-300" />
                    <p className="mt-2 text-xs font-semibold text-neutral-600">
                      No order updates yet
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-400">
                      We’ll show new order and booking updates here.
                    </p>
                  </div>
                )}
          </div>
        </section>
      )}
    </div>
  );
}
