"use client";

/*
 * The signed-in customer's notification inbox and browser push setup for the
 * storefront header: polling, the chime, and the permission prompt.
 */

import { customerAuthHeaders } from "@/lib/auth/customer-session";
import { useCallback, useEffect, useRef, useState } from "react";
import { getTenantUrl } from "@/lib/business/navigation";
import { usePushRefresh } from "@/components/common/use-push-refresh";
import { createReconnector } from "@/lib/core/stream-reconnect";

function applicationServerKeyBytes(value) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");

  return Uint8Array.from(window.atob(base64), (character) =>
    character.charCodeAt(0),
  );
}

function playNotificationChime(audioContextRef) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    const context = audioContextRef.current || new AudioContextClass();
    audioContextRef.current = context;
    if (context.state === "suspended") {
      context.resume().catch((error) => {
        console.warn("Storefront notification audio could not resume:", error);
      });
    }

    const notes = [
      { frequency: 784, start: 0, duration: 0.14 },
      { frequency: 1046.5, start: 0.13, duration: 0.17 },
      { frequency: 1318.5, start: 0.27, duration: 0.24 },
    ];

    for (const note of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + note.start;

      oscillator.type = "sine";
      oscillator.frequency.value = note.frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.duration + 0.02);
    }
  } catch (error) {
    console.warn("Storefront notification sound could not play:", error);
  }
}

export function useStorefrontNotifications({ slug, session }) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationError, setNotificationError] = useState("");
  const notificationsRef = useRef(null);
  const seenNotificationIdsRef = useRef(null);
  const audioContextRef = useRef(null);
  const [pushPromptOpen, setPushPromptOpen] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState(null);
  const [pushState, setPushState] = useState("checking");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState("");
  const [pushTestMessage, setPushTestMessage] = useState("");

  const persistPushSubscription = useCallback(
    async (publicKey) => {
      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      await registration.update();
      const readyRegistration = await navigator.serviceWorker.ready;
      const activeRegistration = readyRegistration || registration;
      const subscription =
        (await activeRegistration.pushManager.getSubscription()) ||
        (await activeRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKeyBytes(publicKey),
        }));
      const response = await fetch("/api/customer/notifications/push", {
        method: "POST",
        headers: {
          ...customerAuthHeaders(slug, session.token),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not enable push notifications");
      }

      setPushTestMessage("");
      setPushState("enabled");
    },
    [session?.token],
  );

  const playSound = useCallback(() => {
    playNotificationChime(audioContextRef);
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!session?.token) return;

    try {
      const response = await fetch("/api/customer/notifications?limit=30", {
        headers: customerAuthHeaders(slug, session.token),
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not load notifications");
      }

      const nextNotifications = data.notifications || [];
      const nextIds = new Set(nextNotifications.map((item) => item.id));
      const previousIds = seenNotificationIdsRef.current;
      seenNotificationIdsRef.current = nextIds;

      if (
        previousIds &&
        nextNotifications.some((item) => !previousIds.has(item.id))
      ) {
        playSound();

        if (
          document.visibilityState === "visible" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          const newest = nextNotifications.find(
            (item) => !previousIds.has(item.id),
          );
          try {
            const registration = await navigator.serviceWorker.ready;
            await registration.showNotification(newest.title, {
              body: newest.body || "",
              icon: "/indocia_logo.webp",
              badge: "/favicon.webp",
              tag: newest.id,
              renotify: true,
              data: {
                link: getTenantUrl(
                  slug,
                  newest.link || `/account/order/${newest.orderId}`,
                ),
              },
            });
          } catch (error) {
            console.warn("Storefront browser notification failed:", error);
          }
        }
      }

      // Most checks find nothing new; keeping the old list skips a redraw.
      setNotifications((previous) =>
        JSON.stringify(previous) === JSON.stringify(nextNotifications)
          ? previous
          : nextNotifications,
      );
      setUnreadNotifications(Number(data.unread || 0));
      setNotificationError("");
    } catch (error) {
      setNotificationError(error.message || "Could not load notifications");
    }
  }, [session?.token, playSound, slug]);

  useEffect(() => {
    if (!session?.token) {
      setNotifications([]);
      setUnreadNotifications(0);
      setNotificationsOpen(false);
      seenNotificationIdsRef.current = null;

      return undefined;
    }

    loadNotifications();

    return undefined;
  }, [session?.token, loadNotifications]);

  /*
   * Live updates: the server sends a signal only when this customer gets a
   * notification, and the inbox is loaded then and not otherwise. A fetch
   * stream (not EventSource) so the auth headers can be sent. On a dropped
   * stream it reconnects and loads once in case a signal was missed.
   */
  const loadRef = useRef(loadNotifications);
  loadRef.current = loadNotifications;

  useEffect(() => {
    if (!session?.token) return undefined;

    const controller = new AbortController();
    let reconnected = false;
    const reconnector = createReconnector(() => connect());

    const connect = async () => {
      try {
        const res = await fetch("/api/customer/notifications/stream", {
          headers: {
            ...customerAuthHeaders(slug, session.token),
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });

        // An expired or invalid session will not recover by retrying.
        if (res.status === 401 || res.status === 403) return;
        if (!res.ok || !res.body) throw new Error("stream refused");

        reconnector.reset();
        if (reconnected) loadRef.current();
        reconnected = true;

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
        reconnected = true;
        reconnector.schedule();
      }
    };

    connect();

    return () => {
      controller.abort();
      reconnector.cancel();
    };
  }, [session?.token, slug]);

  usePushRefresh(loadNotifications, {
    enabled: Boolean(session?.token),
    forCustomer: true,
  });

  useEffect(() => {
    if (notificationsOpen) loadNotifications();
  }, [notificationsOpen, loadNotifications]);

  useEffect(() => {
    if (!session?.token) {
      setPushState("signed-out");
      return undefined;
    }

    let cancelled = false;
    const promptKey = `indocia-customer-push-prompt-${slug}-${session.customer?.id || "account"}`;

    const initializePush = async () => {
      if (
        !window.isSecureContext ||
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        setPushState("unsupported");
        return;
      }

      try {
        const response = await fetch("/api/customer/notifications/push", {
          headers: customerAuthHeaders(slug, session.token),
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        /* An expired or invalid customer session is not an error to report. */
        if (response.status === 401 || response.status === 403) {
          if (!cancelled) setPushState("signed-out");
          return;
        }

        if (!response.ok) {
          throw new Error(data.error || "Could not check push notifications");
        }

        if (cancelled) return;

        setPushPublicKey(data.enabled ? data.publicKey : null);

        if (Notification.permission === "granted") {
          setPushPromptOpen(false);
          localStorage.setItem(promptKey, "true");

          if (!data.enabled || !data.publicKey) {
            setPushState("permission-granted");
            return;
          }

          await persistPushSubscription(data.publicKey);
          return;
        }

        if (Notification.permission === "denied") {
          setPushState("denied");
          return;
        }

        setPushState(data.enabled ? "default" : "unconfigured");
        if (localStorage.getItem(promptKey) !== "true") {
          setPushPromptOpen(true);
        }
      } catch (error) {
        if (cancelled) return;
        console.error("Customer push initialization failed:", error);
        setPushState("error");
      }
    };

    initializePush();

    return () => {
      cancelled = true;
    };
  }, [session?.token, session?.customer?.id, slug, persistPushSubscription]);

  useEffect(() => {
    const unlockAudio = () => {
      if (audioContextRef.current) return;

      try {
        const AudioContextClass =
          window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;

        audioContextRef.current = new AudioContextClass();
        audioContextRef.current.resume().catch((error) => {
          console.warn(
            "Storefront notification audio could not resume:",
            error,
          );
        });
      } catch (error) {
        console.warn("Storefront notification audio is unavailable:", error);
      }
    };

    document.addEventListener("pointerdown", unlockAudio, { once: true });

    return () => {
      document.removeEventListener("pointerdown", unlockAudio);
    };
  }, []);

  const enablePushNotifications = async () => {
    if (!pushPublicKey || pushBusy) return;

    setPushBusy(true);
    setPushError("");

    try {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      const promptKey = `indocia-customer-push-prompt-${slug}-${session.customer?.id || "account"}`;

      if (permission !== "granted") {
        setPushState(permission === "denied" ? "denied" : "default");
        setPushPromptOpen(false);
        localStorage.setItem(promptKey, "true");
        return;
      }

      setPushPromptOpen(false);
      localStorage.setItem(promptKey, "true");

      if (pushPublicKey) {
        await persistPushSubscription(pushPublicKey);
      } else {
        setPushState("permission-granted");
      }
    } catch (error) {
      console.error("Customer push setup failed:", error);
      setPushError(error.message || "Could not enable browser notifications");
    } finally {
      setPushBusy(false);
    }
  };

  const dismissPushPrompt = () => {
    const promptKey = `indocia-customer-push-prompt-${slug}-${session.customer?.id || "account"}`;
    localStorage.setItem(promptKey, "true");
    setPushPromptOpen(false);
  };

  const sendPushTest = async () => {
    if (!session?.token || pushBusy) return;

    setPushBusy(true);
    setPushError("");
    setPushTestMessage("");

    try {
      if (
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        throw new Error(
          "Browser notification permission is not allowed. Enable it in the browser or device settings first.",
        );
      }

      const options = {
        body: "This device can display notifications from this storefront.",
        icon: "/indocia_logo.webp",
        badge: "/favicon.webp",
        tag: `customer-local-test-${Date.now()}`,
        renotify: true,
        vibrate: [150, 80, 150],
        data: { link: getTenantUrl(slug, "") },
      };

      let registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      await registration.update();
      registration = await navigator.serviceWorker.ready;

      try {
        await registration.showNotification(
          "Browser notification test",
          options,
        );
      } catch (serviceWorkerError) {
        console.warn(
          "Service worker notification failed; trying browser notification API:",
          serviceWorkerError,
        );
        const notification = new Notification(
          "Browser notification test",
          options,
        );
        notification.onclick = () => {
          window.focus();
          window.location.assign(getTenantUrl(slug, ""));
          notification.close();
        };
      }

      setPushTestMessage(
        "Local browser notification was sent. Checking background push delivery…",
      );

      if (pushState !== "enabled") {
        setPushTestMessage(
          "Local browser notification was sent. Background push is not subscribed on this device.",
        );
        return;
      }

      const response = await fetch("/api/customer/notifications/push/test", {
        method: "POST",
        headers: customerAuthHeaders(slug, session.token),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not send test notification");
      }

      setPushTestMessage(
        `Local browser notification was sent; server push was accepted for ${data.delivered} device subscription(s).`,
      );
    } catch (error) {
      setPushError(error.message || "Could not send test notification");
    } finally {
      setPushBusy(false);
    }
  };

  useEffect(() => {
    if (!notificationsOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!notificationsRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);

    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [notificationsOpen]);

  const markNotificationsRead = useCallback(
    async (ids = null) => {
      if (!session?.token) return;

      const response = await fetch("/api/customer/notifications", {
        method: "PATCH",
        headers: {
          ...customerAuthHeaders(slug, session.token),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(ids ? { ids } : { all: true }),
        keepalive: true,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not update notifications");
      }

      setNotifications((current) =>
        current.map((notification) =>
          !ids || ids.includes(notification.id)
            ? { ...notification, read: true }
            : notification,
        ),
      );
      setUnreadNotifications((count) =>
        ids ? Math.max(0, count - ids.length) : 0,
      );
      setNotificationError("");
    },
    [session?.token],
  );

  return {
    notificationsOpen,
    setNotificationsOpen,
    notifications,
    unreadNotifications,
    notificationError,
    setNotificationError,
    notificationsRef,
    pushPromptOpen,
    setPushPromptOpen,
    pushPublicKey,
    pushState,
    pushBusy,
    pushError,
    pushTestMessage,
    loadNotifications,
    markNotificationsRead,
    enablePushNotifications,
    dismissPushPrompt,
    sendPushTest,
  };
}
