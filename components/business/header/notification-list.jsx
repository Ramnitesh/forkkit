"use client";

import { Bell, ClipboardList, ReceiptText, Sparkles, XCircle } from "lucide-react";
import { timeAgo, notificationBody, inr } from "./notification-format";
import BookingNotificationDetails from "./booking-notification-details";
import { metaItems } from "./notification-meta-items";

export default function NotificationList({ feed, openNotification }) {
  return (
    <div className="max-h-[calc(100dvh-11.5rem)] overflow-y-auto sm:max-h-[420px]">
      {feed.notifications.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100">
            <Bell className="h-5 w-5 text-neutral-300" />
          </span>

          <p className="mt-2 text-xs font-semibold text-neutral-700">
            No notifications yet
          </p>

          <p className="mt-1 max-w-[220px] text-[10px] leading-relaxed text-neutral-400">
            New orders, payments collected and online bookings
            land here the moment they happen
          </p>
        </div>
      ) : (
        feed.notifications.map((notification) => {
          const meta = notification.meta || null;

          return (
            <button
              key={notification.id}
              type="button"
              onClick={() => openNotification(notification)}
              className={`group relative flex w-full items-start gap-2.5 border-b border-neutral-50 px-3.5 py-3 text-left transition last:border-0 ${
                notification.read
                  ? "bg-white hover:bg-neutral-50"
                  : notification.type === "cancellation"
                    ? "bg-gradient-to-r from-rose-50 via-primary/5 to-white hover:from-rose-100/80 hover:to-white"
                    : "bg-gradient-to-r from-orange-50 via-orange-50/70 to-white hover:from-orange-100/80 hover:to-white"
              }`}
            >
              {!notification.read && (
                <span
                  className={`absolute inset-y-0 left-0 w-1 rounded-r ${
                    notification.type === "cancellation"
                      ? "bg-gradient-to-b from-rose-500 to-red-600"
                      : "bg-gradient-to-b from-orange-500 to-rose-500"
                  }`}
                />
              )}

              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  notification.read
                    ? "bg-neutral-100 text-neutral-400"
                    : notification.type === "payment"
                      ? "bg-emerald-100 text-emerald-600"
                      : notification.type === "booking"
                        ? "bg-violet-100 text-violet-600"
                        : notification.type === "cancellation"
                          ? "bg-rose-100 text-rose-600"
                          : "bg-primary/10 text-primary"
                }`}
              >
                {notification.type === "payment" ? (
                  <ReceiptText className="h-4 w-4" />
                ) : notification.type === "booking" ? (
                  <Sparkles className="h-4 w-4" />
                ) : notification.type === "cancellation" ? (
                  <XCircle className="h-4 w-4" />
                ) : (
                  <ClipboardList className="h-4 w-4" />
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span
                    className={`min-w-0 flex-1 truncate ${notification.read ? "text-xs font-semibold text-neutral-600" : "text-xs font-bold text-neutral-900"}`}
                  >
                    {meta?.customer || notification.title}
                  </span>

                  {!notification.read && (
                    <span className="shrink-0 rounded-full bg-primary px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-primary-foreground">
                      New
                    </span>
                  )}

                  <span className="shrink-0 text-[10px] text-neutral-400">
                    {timeAgo(notification.createdAt)}
                  </span>
                </span>

                <span className="mt-0.5 block truncate text-[11px] text-neutral-500">
                  {meta
                    ? notification.title.replace(
                        `${meta.customer} · `,
                        "",
                      )
                    : notificationBody(notification)}
                </span>

                {notification.type === "booking" && (
                  <BookingNotificationDetails
                    meta={meta}
                    customerName={meta?.customer}
                  />
                )}

                {metaItems(meta, notification.type)}

                {meta && (
                  <span className="mt-1.5 flex items-center gap-2">
                    {meta.total !== undefined && (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-700">
                        {inr(meta.total)}
                      </span>
                    )}

                    {meta.mode && (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium capitalize text-neutral-500">
                        {String(meta.mode).replace("-", " ")}
                      </span>
                    )}

                    {meta.status && (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium capitalize text-neutral-500">
                        {String(meta.status)}
                      </span>
                    )}

                    {meta.amount !== undefined && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {inr(meta.amount)} received
                      </span>
                    )}
                  </span>
                )}
              </span>

              {!notification.read && (
                <span className="mt-2.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" />
              )}
            </button>
          );
        })
      )}
    </div>
  );
}
