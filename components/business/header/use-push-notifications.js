"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

function applicationServerKeyBytes(value) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");

  return Uint8Array.from(window.atob(base64), (character) =>
    character.charCodeAt(0),
  );
}

export default function usePushNotifications({
  user,
  canViewNotifications,
  onLogout,
}) {
  const [pushPublicKey, setPushPublicKey] = useState(null);
  const [pushState, setPushState] = useState("checking");
  const [pushPromptOpen, setPushPromptOpen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTestMessage, setPushTestMessage] = useState("");

  const persistPushSubscription = useCallback(async (publicKey) => {
    const token = localStorage.getItem("indocia-token");

    if (!token) throw new Error("Please sign in again to enable notifications");

    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
    });
    const readyRegistration = await navigator.serviceWorker.ready;
    const activeRegistration = readyRegistration || registration;
    const subscription =
      (await activeRegistration.pushManager.getSubscription()) ||
      (await activeRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKeyBytes(publicKey),
      }));

    const response = await fetch("/api/business/notifications/push", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to enable push notifications");
    }

    setPushState("enabled");
  }, []);

  useEffect(() => {
    if (!user || !canViewNotifications) return;

    let cancelled = false;

    const initializePushNotifications = async () => {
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
        const token = localStorage.getItem("indocia-token");
        const response = await fetch("/api/business/notifications/push", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => ({}));

        if (response.status === 403) {
          if (!cancelled) setPushState("unavailable");
          return;
        }

        if (!response.ok) {
          throw new Error(data.error || "Unable to check push notifications");
        }

        if (cancelled) return;

        if (!data.enabled || !data.publicKey) {
          setPushState("unconfigured");
          return;
        }

        setPushPublicKey(data.publicKey);

        if (Notification.permission === "granted") {
          await persistPushSubscription(data.publicKey);
          return;
        }

        if (Notification.permission === "denied") {
          setPushState("denied");
          return;
        }

        setPushState("default");

        if (
          localStorage.getItem("indocia-push-prompt-dismissed") !== "true" &&
          window.matchMedia("(min-width: 640px)").matches
        ) {
          setPushPromptOpen(true);
        }
      } catch (error) {
        if (cancelled) return;

        console.error("Push notification initialization failed:", error);
        setPushState("error");
      }
    };

    initializePushNotifications();

    return () => {
      cancelled = true;
    };
  }, [canViewNotifications, persistPushSubscription, user]);

  const enablePushNotifications = async () => {
    if (!pushPublicKey || pushBusy) return;

    setPushBusy(true);

    try {
      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        setPushState(permission === "denied" ? "denied" : "default");
        setPushPromptOpen(false);
        localStorage.setItem("indocia-push-prompt-dismissed", "true");
        return;
      }

      await persistPushSubscription(pushPublicKey);
      setPushPromptOpen(false);
      localStorage.setItem("indocia-push-prompt-dismissed", "true");
      toast.success("Push notifications enabled on this device");
    } catch (error) {
      console.error("Push notification setup failed:", error);
      toast.error(error.message || "Unable to enable push notifications");
    } finally {
      setPushBusy(false);
    }
  };

  const dismissPushPrompt = () => {
    localStorage.setItem("indocia-push-prompt-dismissed", "true");
    setPushPromptOpen(false);
  };

  const sendPushTest = async () => {
    if (pushBusy) return;

    setPushBusy(true);
    setPushTestMessage("");

    try {
      const token = localStorage.getItem("indocia-token");
      const response = await fetch("/api/business/notifications/push/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not send test notification");
      }

      setPushTestMessage(
        `Test notification sent to ${data.delivered} device${data.delivered === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      toast.error(error.message || "Could not send test notification");
      setPushTestMessage("");
    } finally {
      setPushBusy(false);
    }
  };

  /*
   * Logout and push subscription cleanup.
   */
  const logout = async () => {
    let cleanupError = null;

    try {
      const registration =
        "serviceWorker" in navigator
          ? await navigator.serviceWorker.getRegistration("/")
          : null;
      const subscription = await registration?.pushManager.getSubscription();

      if (subscription) {
        const token = localStorage.getItem("indocia-token");

        if (token) {
          const response = await fetch("/api/business/notifications/push", {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          });

          if (!response.ok) {
            const data = await response.json();
            throw new Error(
              data.error ||
                "Could not remove this device's notification subscription",
            );
          }
        }

        await subscription.unsubscribe();
      }
    } catch (error) {
      cleanupError = error;
    }

    if (cleanupError) {
      console.error("Push subscription cleanup failed:", cleanupError);
      toast.error("This device's push subscription could not be removed");
    }

    onLogout?.();
  };

  return {
    pushPublicKey,
    pushState,
    pushPromptOpen,
    setPushPromptOpen,
    pushBusy,
    pushTestMessage,
    enablePushNotifications,
    dismissPushPrompt,
    sendPushTest,
    logout,
  };
}
