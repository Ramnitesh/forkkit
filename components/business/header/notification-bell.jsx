"use client";

import { Bell, CheckCheck } from "lucide-react";
import PushStatus from "./push-status";
import NotificationList from "./notification-list";

export default function NotificationBell({
  bellRef,
  bellOpen,
  openBell,
  feed,
  markAllRead,
  openNotification,
  push,
}) {
  return (
    <div className="relative" ref={bellRef}>
      <button
        type="button"
        onClick={openBell}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full transition ${
          bellOpen
            ? "bg-neutral-100 text-neutral-900"
            : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        }`}
        aria-label={`Notifications${
          feed.unread ? ` (${feed.unread} unread)` : ""
        }`}
      >
        <Bell className="h-[18px] w-[18px]" />

        {feed.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] animate-pulse items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {feed.unread > 99 ? "99+" : feed.unread}
          </span>
        )}
      </button>

      {bellOpen && (
        <div className="fixed left-3 right-3 top-[3.75rem] z-50 max-h-[calc(100dvh-4.5rem)] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:max-h-none sm:w-[400px]">
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl shadow-neutral-900/10">
            <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50/60 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <p className="text-xs font-bold text-neutral-900">
                  Notifications
                </p>

                {feed.unread > 0 && (
                  <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                    {feed.unread} new
                  </span>
                )}
              </div>

              {feed.notifications.length > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="flex items-center gap-1 rounded-md border border-input bg-secondary px-1.5 py-1 text-[10px] font-semibold text-secondary-foreground transition hover:bg-secondary/80"
                >
                  <CheckCheck className="h-3 w-3" />
                  Mark all read
                </button>
              )}
            </div>

            <PushStatus push={push} />

            <NotificationList
              feed={feed}
              openNotification={openNotification}
            />
          </div>
        </div>
      )}
    </div>
  );
}
