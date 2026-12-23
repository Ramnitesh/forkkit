"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { notificationTitle } from "@/lib/messaging/notification-message";
import {
  detailedNotificationSummary,
  notificationBody,
} from "./notification-format";
import NotificationToast from "./notification-toast";
import { isForAnotherUser, isOwnAction } from "@/lib/messaging/notification-actor";
import { toastStyles } from "./toast-styles";
import { usePushRefresh } from "@/components/common/use-push-refresh";
import { createReconnector } from "@/lib/core/stream-reconnect";

export default function useNotificationFeed({
  canViewNotifications,
  title,
  router,
  ding,
  stopRing,
  bellOpen,
  setBellOpen,
  currentUserId = null,
}) {
  const [feed, setFeed] = useState({ notifications: [], unread: 0 });
  const seenIdsRef = useRef(null);
  const baseTitleRef = useRef(null);

  /*
   * OS-level notification.
   */
  const systemAlert = (notification) => {
    try {
      if (
        typeof window === "undefined" ||
        !("Notification" in window) ||
        Notification.permission !== "granted" ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      const popup = new Notification(notificationTitle(notification), {
        body: detailedNotificationSummary(notification)
          .join("\n")
          .slice(0, 420),
        tag: notification.id,
        silent: true,
      });

      popup.onclick = () => {
        stopRing();

        window.focus();

        if (notification.link) router.push(notification.link);

        popup.close();
      };
    } catch {
      /* the in-app toast still carries the news */
    }
  };

  /*
   * Follow notification deep links.
   */
  const goToLink = (target) => {
    // Stop ringtone immediately when a notification is opened.
    stopRing();

    if (!target) return;

    const [targetPath, targetQuery] = target.split("?");

    if (
      window.location.pathname === targetPath &&
      window.location.search === (targetQuery ? `?${targetQuery}` : "")
    ) {
      window.location.reload();
      return;
    }

    router.push(target);
  };

  /*
   * Announce fresh notifications.
   */
  const announce = (fresh) => {
    /* An action the signed-in user took themselves is in the list, but not announced. */
    const loud = fresh.filter(
      (notification) =>
        ["order", "payment", "booking", "cancellation"].includes(
          notification.type,
        ) &&
        !isOwnAction(notification, currentUserId) &&
        /* An assignment pops up only for the person it was assigned to. */
        !isForAnotherUser(notification, currentUserId),
    );

    if (!loud.length) return;

    ding({ urgent: loud.some((notification) => notification.type === "order") });

    loud.slice(0, 3).forEach((notification) => {
      const styles = toastStyles(notification.type);
      const TypeIcon = styles.icon;
      const meta = notification.meta || {};
      const customerName = meta.customer || "Customer";
      const detail =
        notification.type === "cancellation"
          ? notification.title.replace(`${customerName} `, "")
          : notification.type === "payment"
            ? notification.title.replace(`${customerName} · `, "")
            : notification.type === "booking"
              ? `${meta.bookingType || "Booking"}${meta.bookingRef ? ` · #${meta.bookingRef}` : ""}`
              : notificationBody(notification);

      const items = Array.isArray(meta.items)
        ? meta.items.slice(0, 5)
        : [];

      const extraItems = Math.max(
        0,
        Number(meta.itemsCount ?? meta.items?.length ?? 0) - items.length,
      );

      toast.custom(
        (id) => (
          <NotificationToast
            id={id}
            notification={notification}
            styles={styles}
            TypeIcon={TypeIcon}
            meta={meta}
            customerName={customerName}
            detail={detail}
            items={items}
            extraItems={extraItems}
            goToLink={goToLink}
          />
        ),
        { duration: 7000 },
      );

      systemAlert(notification);
    });
  };

  /*
   * Load notifications.
   */
  const load = useCallback(async () => {
    if (!canViewNotifications) return;

    try {
      const token = localStorage.getItem("indocia-token");

      if (!token) return;

      const res = await fetch("/api/business/notifications", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) return;

      const data = await res.json();

      const list = Array.isArray(data.notifications) ? data.notifications : [];

      const next = { notifications: list, unread: Number(data.unread || 0) };

      // Most checks find nothing new; keeping the old object skips a redraw.
      setFeed((previous) =>
        JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
      );

      const unreadIds = list
        .filter((notification) => !notification.read)
        .map((notification) => notification.id);

      if (Array.isArray(seenIdsRef.current)) {
        announce(
          list.filter(
            (notification) =>
              !notification.read &&
              !seenIdsRef.current.includes(notification.id),
          ),
        );
      }

      seenIdsRef.current = unreadIds;
    } catch {
      /* the bell never shouts about its own failures */
    }
  }, [canViewNotifications, router, title]);

  useEffect(() => {
    if (!canViewNotifications) return;

    // Seen ids are kept across page changes, so an alert that arrives just
    // before one is still announced.
    load();
    // Once per sign-in: `load` changes with the page title, which is no reason
    // to ask again.
  }, [canViewNotifications]);

  usePushRefresh(load, { enabled: canViewNotifications });

  /*
   * Live updates. The server keeps one stream open and sends a signal only
   * when a notification is created; the feed is fetched then and not otherwise.
   * It is a fetch rather than an EventSource so the auth header can be sent.
   * If the stream drops it reconnects, and loads once on reconnect in case a
   * signal was missed meanwhile.
   */
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (!canViewNotifications) return undefined;

    const controller = new AbortController();
    let attempt = 0;
    const reconnector = createReconnector(() => connect());

    const connect = async () => {
      const token = localStorage.getItem("indocia-token");

      try {
        const res = await fetch("/api/business/notifications/stream", {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });

        // An expired or invalid session will not recover by retrying.
        if (res.status === 401 || res.status === 403) return;
        if (!res.ok || !res.body) throw new Error("stream refused");

        reconnector.reset();
        if (attempt > 0) loadRef.current();
        attempt = 1;

        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";

        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += value;
          const events = buffer.split("\n\n");
          buffer = events.pop();

          if (events.some((event) => event.includes("event: notification"))) {
            loadRef.current();
          }
        }
      } catch {
        if (controller.signal.aborted) return;
      }

      if (!controller.signal.aborted) {
        attempt = Math.max(attempt, 1);
        reconnector.schedule();
      }
    };

    connect();

    return () => {
      controller.abort();
      reconnector.cancel();
    };
  }, [canViewNotifications]);

  useEffect(() => {
    if (bellOpen) load();
  }, [bellOpen]);

  /*
   * Browser tab title.
   */
  useEffect(() => {
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title || "Indocia";
    }

    document.title =
      feed.unread > 0
        ? `(${feed.unread}) ${baseTitleRef.current}`
        : baseTitleRef.current;
  }, [feed.unread]);

  /*
   * Open notification.
   */
  const openNotification = async (notification) => {
    // Stop ringtone immediately when a notification is clicked.
    stopRing();

    const target = notification.link;

    try {
      const token = localStorage.getItem("indocia-token");

      if (token && !notification.read) {
        await fetch("/api/business/notifications", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ ids: [notification.id] }),
        });
      }
    } catch {
      /* reading must never block navigation */
    }

    setBellOpen(false);

    if (!target) {
      await load();
      return;
    }

    goToLink(target);

    await load();
  };

  /*
   * Mark all notifications as read.
   */
  const markAllRead = async () => {
    setFeed((prev) => ({
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      unread: 0,
    }));

    const token = localStorage.getItem("indocia-token");

    if (token) {
      try {
        const res = await fetch("/api/business/notifications", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ all: true }),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          toast.error(body.error || "Could not mark all as read");
        }
      } catch {
        toast.error("Network error - could not mark all as read");
      }
    }

    await load();
  };

  return { feed, openNotification, markAllRead };
}
