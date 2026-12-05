"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import Link from "next/link";

import {
  Bell,
  CalendarDays,
  CheckCheck,
  Heart,
  Loader2,
  ShoppingBag,
  Store,
} from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { useWishlistStore } from "@/lib/wishlist-store";
import { getDefaultAddress } from "@/lib/addresses";
import {
  formatTimeShort,
  getBusinessStatusLabel,
  getDayHoursDetail,
  isDayOpenAllDay,
} from "@/lib/business-hours";
import { getTenantUrl } from "@/lib/navigation";
import { toDisplayName } from "@/lib/display-name";
import { BOOKINGS_KEY } from "@/lib/modules";
import { getReadableColor } from "@/lib/utils";
import {
  isAlwaysOpenTemplate,
  canUseStorefrontBookings,
  getRecordCapabilities,
  supportsDelivery,
  supportsWishlist,
} from "@/lib/business-capabilities";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";
import { useStorefrontSession } from "./storefront-session-provider";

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

/**
 * The storefront header, on every breakpoint.
 *
 * The store identity sits on the left; a page-appropriate action and the
 * profile button sit on the right. The profile button is the single entry
 * point to the menu - there is no separate hamburger - so this file stays the
 * only place the top-right cluster is defined.
 *
 * On the storefront home the bar overlays the cover image (`overlay`): it is
 * taken out of flow, painted transparent, and given a soft dark gradient so
 * the white controls stay readable over an arbitrary banner. As soon as the
 * page scrolls, the banner is behind us and the bar turns solid - otherwise
 * the white controls would sit on the white page underneath.
 *
 * The right-hand action follows the page: a wishlist shortcut on
 * retail/lifestyle storefronts, a cart by default, a booking shortcut on the
 * cart page itself (where the cart would be redundant), and only the profile
 * button when the store has neither.
 */
export default function StorefrontHeader({
  slug,
  store,
  onOpenMore,
  activeSection,
  overlay = false,
}) {
  const { primary, template, industry, storefrontPro, bookingsEnabled } =
    useTenantTheme();

  const { items } = useCart();

  const { ids: wishlistIds } = useWishlistStore(slug);

  const wishlistCount = wishlistIds.length;

  /*
   * The signed-in customer's default address, shown under the store name on
   * delivery storefronts so a returning shopper can see where their last order
   * is going before they open the cart. Read from the shared session (which the
   * layout already hydrates) rather than a separate fetch.
   */
  const { session } = useStorefrontSession();

  const defaultAddress = getDefaultAddress(session?.customer?.addresses);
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
          Authorization: `Bearer ${session.token}`,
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
        headers: { Authorization: `Bearer ${session.token}` },
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not load notifications");
      }

      const nextNotifications = data.notifications || [];
      const nextIds = new Set(nextNotifications.map((item) => item.id));
      const previousIds = seenNotificationIdsRef.current;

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

      seenNotificationIdsRef.current = nextIds;
      setNotifications(nextNotifications);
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

    const interval = window.setInterval(loadNotifications, 30_000);

    return () => window.clearInterval(interval);
  }, [session?.token, loadNotifications]);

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
          headers: { Authorization: `Bearer ${session.token}` },
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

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
        headers: { Authorization: `Bearer ${session.token}` },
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
          Authorization: `Bearer ${session.token}`,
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

  const showDeliveryAddress =
    Boolean(defaultAddress) && supportsDelivery(template);

  const totalItems = items.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  const name = toDisplayName(store?.name) || "Store";

  /*
   * Retail / lifestyle gets a wishlist shortcut beside the cart. The decision
   * follows the business type (industry), not the resolved template slug:
   * boutique, florist and stationery each have their own template but are
   * retail shops all the same, so a `template === "retail"` check would hide
   * their heart. Both identity fields come from the tenant theme, already
   * resolved by the layout.
   */
  const canUseWishlist = storefrontPro && supportsWishlist(template, industry);

  /*
   * The overlay header is only legible while the banner is behind it. Track the
   * scroll position so it can turn solid the moment the page moves.
   */
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlay) return undefined;

    const onScroll = () => setScrolled(window.scrollY > 16);

    onScroll();

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);

  const onLight = !overlay || scrolled;

  /*
   * Today's opening hours, shown under the name. Resolved after mount so the
   * server-rendered HTML never disagrees with the browser's clock across a
   * timezone or a midnight boundary. Stores with no hours configured get no
   * subtitle rather than a misleading "Closed today".
   */
  const businessHours = store?.businessHours || null;

  /*
   * Always-open industries (retail, hotels) hide the hours subtitle unless a
   * 24-hour schedule is explicitly configured - in that case showing
   * "Open 24 hours" under the name is useful rather than noise.
   */
  const hideHours =
    isAlwaysOpenTemplate(template) || isAlwaysOpenTemplate(industry);

  const hasBookingsFeature =
    bookingsEnabled ||
    (Array.isArray(store?.enabledModules) &&
      store.enabledModules.includes(BOOKINGS_KEY));
  const canBook = canUseStorefrontBookings({
    bookingsEnabled: hasBookingsFeature,
  });
  const recordCapabilities = getRecordCapabilities(template);

  const [hoursLabel, setHoursLabel] = useState("");

  useEffect(() => {
    if (!businessHours || typeof businessHours !== "object") {
      setHoursLabel("");

      return undefined;
    }

    const refresh = () => {
      const now = new Date();

      if (isDayOpenAllDay(businessHours, new Date())) {
        setHoursLabel("Open 24 hours");

        return;
      }

      const status = getBusinessStatusLabel(businessHours, now);
      const todaySegments = getDayHoursDetail(businessHours, now).segments;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const toMinutes = (time) => {
        const [hours, minutes] = String(time || "")
          .split(":")
          .map(Number);

        return hours * 60 + minutes;
      };
      const onBreak = todaySegments.some(
        (segment) =>
          segment.type === "break" &&
          currentMinutes >= toMinutes(segment.open) &&
          currentMinutes < toMinutes(segment.close),
      );

      const availableOptions = [];

      if (recordCapabilities.hasOrders) {
        availableOptions.push(onBreak ? "orders" : "pre-orders");
      }

      if (canBook) {
        availableOptions.push(
          recordCapabilities.isService ? "appointments" : "bookings",
        );
      }

      const availabilityLabel =
        availableOptions.length > 1
          ? `${availableOptions[0][0].toUpperCase()}${availableOptions[0].slice(1)} and ${availableOptions.slice(1).join(", ")} available`
          : availableOptions[0]
            ? `${availableOptions[0][0].toUpperCase()}${availableOptions[0].slice(1)} available`
            : "";

      if (onBreak || status.state === "break") {
        setHoursLabel(
          `On Break${availabilityLabel ? ` · ${availabilityLabel}` : ""}`,
        );

        return;
      }

      if (status.state !== "open") {
        setHoursLabel(
          `Closed${availabilityLabel ? ` · ${availabilityLabel}` : ""}`,
        );

        return;
      }

      const firstOpen = todaySegments.reduce(
        (earliest, segment) =>
          segment.open && (!earliest || segment.open < earliest)
            ? segment.open
            : earliest,
        "",
      );
      const lastClose = todaySegments.reduce(
        (latest, segment) =>
          segment.close && (!latest || segment.close > latest)
            ? segment.close
            : latest,
        "",
      );

      setHoursLabel(
        firstOpen && lastClose
          ? `Open now · ${formatTimeShort(firstOpen)} – ${formatTimeShort(lastClose)}`
          : "Open now",
      );
    };

    refresh();

    const timer = setInterval(refresh, 60 * 1000);

    return () => clearInterval(timer);
  }, [
    businessHours,
    canBook,
    recordCapabilities.hasOrders,
    recordCapabilities.isService,
  ]);

  const onCartPage = activeSection === "cart";
  const showCart = !onCartPage;

  const showBooking =
    onCartPage &&
    canUseStorefrontBookings({ bookingsEnabled: hasBookingsFeature });

  const iconButton = `grid h-10 w-10 shrink-0 place-items-center rounded-full transition ${
    onLight ? "hover:bg-neutral-100" : "text-white hover:bg-white/15"
  }`;

  const headerClass = overlay
    ? scrolled
      ? "fixed inset-x-0 top-0 z-[100] border-b border-neutral-200 bg-white/95 backdrop-blur"
      : "fixed inset-x-0 top-0 z-[100] bg-gradient-to-b from-black/60 via-black/30 to-transparent"
    : "sticky top-0 z-[100] border-b border-neutral-200 bg-white/95 backdrop-blur";

  return (
    <>
      <header className={headerClass}>
        <div className="mx-auto flex min-h-14 max-w-6xl items-center gap-2 px-4 py-2 md:px-6">
          <Link
            href={getTenantUrl(slug, "")}
            className="flex min-w-0 shrink items-center gap-2"
            aria-label={`${name} home`}
          >
            {store?.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.logo}
                alt=""
                className={`h-8 w-8 shrink-0 rounded-full object-cover ${onLight ? "" : "ring-2 ring-white/80"}`}
              />
            ) : (
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                style={{
                  background: primary,
                  color: getReadableColor(primary),
                }}
              >
                <Store className="h-4 w-4" />
              </span>
            )}

            <span className="flex min-w-0 flex-col">
              <span
                className={`max-w-[8rem] truncate text-sm font-black leading-tight sm:max-w-[12rem] ${onLight ? "text-neutral-900" : "text-white"}`}
              >
                {name}
              </span>

              {showDeliveryAddress && hoursLabel !== "Open 24 hours" && (
                <span
                  className={`max-w-[8rem] truncate text-[11px] leading-tight sm:max-w-[12rem] ${onLight ? "text-neutral-500" : "text-white/80"}`}
                  title={defaultAddress.line}
                >
                  Deliver to {defaultAddress.line}
                </span>
              )}

              {hoursLabel &&
                ((!showDeliveryAddress && !hideHours) ||
                  hoursLabel === "Open 24 hours") && (
                  <span
                    className={`whitespace-normal break-words text-[11px] leading-tight ${onLight ? "text-neutral-500" : "text-white/80"}`}
                  >
                    {hoursLabel}
                  </span>
                )}
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {canUseWishlist && (
              <Link
                href={getTenantUrl(slug, "/wishlist")}
                aria-label="Your wishlist"
                className={`relative ${iconButton}`}
              >
                <Heart className="h-5 w-5" />

                {wishlistCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>
            )}

            {showCart && (
              <Link
                href={getTenantUrl(slug, "/cart")}
                aria-label="Your cart"
                className={`relative ${iconButton}`}
              >
                <ShoppingBag className="h-5 w-5" />

                {totalItems > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold"
                    style={{
                      background: primary,
                      color: getReadableColor(primary),
                    }}
                  >
                    {totalItems}
                  </span>
                )}
              </Link>
            )}

            {showBooking && (
              <Link
                href={getTenantUrl(slug, "/booking")}
                aria-label="Book an appointment"
                className={iconButton}
              >
                <CalendarDays className="h-5 w-5" />
              </Link>
            )}

            {session?.token && (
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
            )}

            <StorefrontAccountButton
              primaryColor={primary}
              light={!onLight}
              onPress={onOpenMore}
            />
          </div>
        </div>
      </header>
      {pushPromptOpen && (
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
      )}
    </>
  );
}
