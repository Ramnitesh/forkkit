"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  Armchair,
  Bell,
  BellRing,
  Boxes,
  Building2,
  CheckCheck,
  ClipboardList,
  Contact,
  Crown,
  Expand,
  ExternalLink,
  FolderTree,
  Gift,
  Headset,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MonitorSmartphone,
  Package,
  PauseCircle,
  Plus,
  ReceiptText,
  RotateCcw,
  Settings,
  Shrink,
  Sparkles,
  Store,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

import { isServiceTemplate } from "@/lib/product-types";
import { canAccess } from "@/lib/permissions";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function applicationServerKeyBytes(value) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");

  return Uint8Array.from(window.atob(base64), (character) =>
    character.charCodeAt(0),
  );
}

/*
 * The one header every business page shares.
 *
 * Left: the page's icon and name - the icon is the same one the sidebar
 * shows for that route, so the page announces itself twice as loudly as
 * before without saying anything new. On small screens the hamburger
 * (which opens the sidebar) leads the row, because the old mobile logo
 * bar merged into this one.
 *
 * Right: the notification bell - a live feed, polled every 30 seconds,
 * of the things that happen to a business: orders taken, payments
 * collected, bookings landing from the storefront. Each row carries who
 * ordered, what they ordered and what it came to, and tapping it opens
 * that record in full. Next to it, the profile chip.
 *
 * The POS register keeps its own chrome; the layout skips this header
 * there.
 */

const PAGE_ITEMS = [
  { match: /^\/business\/?$/, name: "Dashboard", icon: LayoutDashboard },
  { match: /^\/business\/categories/, name: "Categories", icon: FolderTree },
  {
    match: /^\/business\/products/,
    name: "Products",
    service: "Services",
    icon: Package,
  },
  {
    match: /^\/business\/orders/,
    name: "Orders",
    service: "Appointments",
    icon: ClipboardList,
  },
  { match: /^\/business\/returns/, name: "Returns", icon: RotateCcw },
  { match: /^\/business\/resources/, name: "Resources", icon: Armchair },
  { match: /^\/business\/inventory/, name: "Inventory", icon: Boxes },
  { match: /^\/business\/outlets/, name: "Outlets", icon: Building2 },
  { match: /^\/business\/customers\/[^/]+$/, name: "Customer", icon: Contact },
  { match: /^\/business\/customers/, name: "Customers", icon: Contact },
  { match: /^\/business\/activity/, name: "Activity", icon: Activity },
  { match: /^\/business\/wallet/, name: "Wallet", icon: Wallet },
  { match: /^\/business\/membership/, name: "Membership", icon: Crown },
  { match: /^\/business\/coupons/, name: "Referral Rewards", icon: Gift },
  { match: /^\/business\/invoices/, name: "Invoices", icon: ReceiptText },
  { match: /^\/business\/marketing/, name: "Marketing", icon: Megaphone },
  { match: /^\/business\/team/, name: "Team & Staff", icon: Users },
  { match: /^\/business\/settings/, name: "Settings", icon: Settings },
  { match: /^\/business\/features/, name: "Features", icon: Sparkles },
  {
    match: /^\/business\/customer-support/,
    name: "Help & Support",
    icon: Headset,
  },
  { match: /^\/business\/subscription/, name: "Subscription", icon: Sparkles },
];

export function getBusinessPageMeta(pathname) {
  return PAGE_ITEMS.find(({ match }) => match.test(pathname)) || PAGE_ITEMS[0];
}

function timeAgo(iso) {
  const then = new Date(iso).getTime();

  if (Number.isNaN(then)) return "";

  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));

  if (secs < 60) return "just now";

  const mins = Math.floor(secs / 60);

  if (mins < 60) return `${mins}m ago`;

  const hours = Math.floor(mins / 60);

  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days}d ago`;

  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function notificationBody(notification) {
  if (notification.type !== "booking") return notification.body || "";

  return (notification.body || "")
    .split(" · ")
    .filter((detail) => !detail.trim().toLowerCase().startsWith("phone:"))
    .join(" · ");
}

function initialsOf(name) {
  return String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const inr = (value) =>
  `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;

function BookingNotificationDetails({ meta, customerName }) {
  const details = [
    ["Booking", meta?.bookingType],
    ["Date & time", meta?.when],
    ["Choose your space", meta?.space || "Any"],
    ["Prefer a team member?", meta?.teamMember || "Any"],
    ["Check-out", meta?.checkOut],
    ["Nights", meta?.nights],
    ["Guests", meta?.guests],
    ["Table", meta?.tableNumber],
    ["Occasion", meta?.occasion],
    ["Note", meta?.notes],
  ].filter(([, value]) => value !== null && value !== undefined && value !== "");

  return (
    <span className="mt-2 grid gap-1 rounded-lg bg-violet-50/70 px-2.5 py-2 text-[10px] leading-snug text-neutral-600">
      <span>
        <span className="font-semibold text-neutral-800">Your details:</span>{" "}
        {customerName || "Customer"}
      </span>
      {details.map(([label, value]) => (
        <span key={label}>
          <span className="font-semibold text-neutral-800">{label}:</span>{" "}
          {String(value)}
        </span>
      ))}
    </span>
  );
}

export default function AppHeader({ user, tenant, onLogout, onMenuClick }) {
  const pathname = usePathname();
  const router = useRouter();

  const [feed, setFeed] = useState({ notifications: [], unread: 0 });
  const [bellOpen, setBellOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState(null);
  const [pushState, setPushState] = useState("checking");
  const [pushPromptOpen, setPushPromptOpen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTestMessage, setPushTestMessage] = useState("");

  const bellRef = useRef(null);
  const profileRef = useRef(null);

  /*
   * New-arrival alerts. The feed is polled, so "new" means: unread rows
   * whose ids were not in the previous poll. The very first load only
   * seeds the baseline - a page that just opened must not greet its
   * owner with dings for notifications that arrived while they were
   * away; the badge already tells that story.
   */
  const seenIdsRef = useRef(null);
  const baseTitleRef = useRef(null);
  const audioCtxRef = useRef(null);

  const serviceTemplate = isServiceTemplate(tenant?.template);
  const page = getBusinessPageMeta(pathname || "");
  const PageIcon = page.icon;
  const title = serviceTemplate && page.service ? page.service : page.name;
  const isDashboard = /^\/business\/?$/.test(pathname || "");
  const isOrdersPage = /^\/business\/orders\/?$/.test(pathname || "");

  /*
   * The bell and background push both expose order/customer activity, so
   * they follow the same grant as the API. A staff member whose role does
   * not include either module must not see the bell (or trigger its setup
   * requests), otherwise the header produces a 403 on every login.
   */
  const canViewNotifications =
    canAccess(user?.permissions, "orders", "read") ||
    canAccess(user?.permissions, "customers", "read");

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

        /*
         * A grant revoked after the profile was loaded is an expected auth
         * outcome, not an application failure. Leave the bell quiet instead
         * of logging the API's 403 into the console.
         */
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
   * A page can publish a one-line subtitle under its title. The page sets
   * `window.__forkkitSubtitle`
   * and fires a `forkkit:subtitle` event; the header mirrors it under
   * the title and forgets it the moment the page navigates away.
   */
  const [subtitle, setSubtitle] = useState(null);

  useEffect(() => {
    setSubtitle(window.__forkkitSubtitle || null);

    const onSubtitle = (event) => setSubtitle(event.detail || null);

    window.addEventListener("forkkit:subtitle", onSubtitle);

    return () => window.removeEventListener("forkkit:subtitle", onSubtitle);
  }, []);

  /*
   * The POS register publishes its Held / fullscreen callbacks here so the
   * shared header can carry those controls. It clears them on unmount, which
   * keeps them off every other business page.
   */
  const [posActions, setPosActions] = useState(null);

  useEffect(() => {
    setPosActions(window.__forkkitPosActions || null);

    const onPosActions = (event) => setPosActions(event.detail || null);

    window.addEventListener("forkkit:pos-actions", onPosActions);

    return () => window.removeEventListener("forkkit:pos-actions", onPosActions);
  }, []);

  /*
   * Catalog pages publish their primary create action here so the shared
   * header can carry an icon-only Add button. It clears on unmount, keeping
   * the control off every other business page.
   */
  const [headerAction, setHeaderAction] = useState(null);

  useEffect(() => {
    setHeaderAction(window.__forkkitHeaderAction || null);

    const onHeaderAction = (event) => setHeaderAction(event.detail || null);

    window.addEventListener("forkkit:header-action", onHeaderAction);

    return () =>
      window.removeEventListener("forkkit:header-action", onHeaderAction);
  }, []);

  /*
   * Same POS entitlement the Orders screen uses: read + create + edit orders
   * and read products, with the owner/manager roles always allowed.
   */
  const privilegedRole = ["owner", "manager", "super_admin"].includes(
    String(user?.role || "").toLowerCase(),
  );

  const canUsePos =
    privilegedRole ||
    (canAccess(user?.permissions, "orders", "read") &&
      canAccess(user?.permissions, "orders", "create") &&
      canAccess(user?.permissions, "orders", "edit") &&
      canAccess(user?.permissions, "products", "read"));

  /*
   * One shared AudioContext, woken up by the first tap anywhere on the
   * page. A context created inside a poll callback starts "suspended" -
   * the browser silences anything made without a user gesture - so the
   * chime borrows the gesture instead: the context is created (and
   * resumed) the moment the owner first clicks, and every later ding
   * rides on that already-running context.
   */
  const ensureAudio = () => {
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;

      if (!AudioCtor) return null;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }

      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }

      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const wake = () => ensureAudio();

    window.addEventListener("pointerdown", wake, { once: true });

    return () => window.removeEventListener("pointerdown", wake);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* A three-note chime on the shared context. */
  const ding = () => {
    try {
      const ctx = ensureAudio();

      if (!ctx) return;

      const note = (freq, start, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(
          0.16,
          ctx.currentTime + start + 0.02,
        );
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          ctx.currentTime + start + dur,
        );

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + dur + 0.05);
      };

      note(784, 0, 0.16);
      note(1046.5, 0.14, 0.2);
      note(1318.5, 0.28, 0.35);
    } catch {
      /* silence is an acceptable fallback for a chime */
    }
  };

  /* The OS-level popup, for when the tab is in the background. */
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

      const popup = new Notification(notification.title, {
        body: notificationBody(notification),
        tag: notification.id,
      });

      popup.onclick = () => {
        window.focus();

        if (notification.link) router.push(notification.link);

        popup.close();
      };
    } catch {
      /* the in-app toast still carries the news */
    }
  };

  /*
   * Follow a notification's deep link. A push lands on the record via the
   * orders screen's `?id=` handling - but if THIS link is already the
   * current URL (the owner tapped the same notification twice, or came
   * back to the toast twice), a push is a no-op as far as React can tell
   * and the record would seem dead. Reloading remounts the screen and
   * re-runs its deep-link effect.
   */
  const goToLink = (target) => {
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

  const toastStyles = (type) =>
    type === "cancellation"
      ? {
          chip: "bg-rose-100 text-rose-700",
          bar: "from-rose-500 to-red-600",
          icon: XCircle,
          kicker: "Order cancelled",
          kickerText: "text-rose-700",
        }
      : type === "payment"
        ? {
          chip: "bg-emerald-100 text-emerald-600",
          bar: "from-emerald-500 to-teal-500",
          icon: ReceiptText,
          kicker: "Payment received",
          kickerText: "text-emerald-600",
        }
        : type === "booking"
          ? {
            chip: "bg-violet-100 text-violet-600",
            bar: "from-violet-500 to-fuchsia-500",
            icon: Sparkles,
            kicker: "New booking",
            kickerText: "text-violet-600",
          }
          : {
              chip: "bg-primary/10 text-primary",
              bar: "from-orange-500 to-rose-500",
              icon: ClipboardList,
              kicker: "New order",
              kickerText: "text-primary",
            };

  const announce = (fresh) => {
    /*
     * Only meaningful customer activity wakes the owner: new orders,
     * bookings, cancellations and payments.
     */
    const loud = fresh.filter((notification) =>
      ["order", "payment", "booking", "cancellation"].includes(
        notification.type,
      ),
    );

    if (!loud.length) return;

    ding();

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
        ? meta.items.slice(0, notification.type === "booking" ? 4 : 2)
        : [];
      const extraItems = Math.max(
        0,
        Number(meta.itemsCount ?? meta.items?.length ?? 0) - items.length,
      );

      toast.custom(
        (id) => (
          <div
            role="status"
            className="pointer-events-auto relative flex w-[390px] max-w-[calc(100vw-1.5rem)] items-start gap-3 overflow-hidden rounded-2xl border border-neutral-200/80 bg-white p-3.5 pl-4 text-left shadow-[0_16px_48px_-12px_rgba(15,23,42,0.32)] ring-1 ring-black/[0.03] transition"
          >
            <span
              className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${styles.bar}`}
            />

            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-black/[0.03] ${styles.chip}`}
            >
              <TypeIcon className="h-5 w-5" />
            </span>

            <button
              type="button"
              onClick={() => {
                toast.dismiss(id);
                goToLink(notification.link);
              }}
              className="min-w-0 flex-1 rounded-md pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Open notification: ${notification.title}`}
            >
              <span className="flex items-center gap-2">
                <span className={`text-[9px] font-bold uppercase tracking-[0.12em] ${styles.kickerText}`}>
                  {styles.kicker}
                </span>
                <span className="ml-auto shrink-0 text-[10px] font-medium text-neutral-400">
                  {timeAgo(notification.createdAt)}
                </span>
              </span>

              <span className="mt-0.5 block truncate text-[13px] font-bold leading-snug text-neutral-900">
                {customerName}
              </span>

              {detail && (
                <span className="mt-0.5 block truncate text-[11px] font-medium text-neutral-500">
                  {detail}
                </span>
              )}

              {notification.type === "booking" && (
                <BookingNotificationDetails
                  meta={meta}
                  customerName={customerName}
                />
              )}

              {items.length > 0 && (
                <span className="mt-2 grid gap-1 rounded-lg bg-neutral-50 px-2 py-1.5">
                  {items.map((item, index) => (
                    <span
                      key={index}
                      className="grid gap-0.5 text-[11px] leading-snug text-neutral-600"
                    >
                      <span>
                        <span className="font-bold text-neutral-800">
                          {Number(item.qty) || 1}×
                        </span>{" "}
                        <span className="font-medium text-neutral-800">
                          {item.name}
                        </span>
                      </span>
                      {item.variantLabel && (
                        <span className="pl-4">{item.variantLabel}</span>
                      )}
                      {item.duration && (
                        <span className="pl-4">
                          Duration: {item.duration}
                          {Number.isFinite(Number(item.duration))
                            ? " min"
                            : ""}
                        </span>
                      )}
                      {item.addons?.length > 0 && (
                        <span className="pl-4">
                          Add-ons:{" "}
                          {item.addons
                            .map((addon) =>
                              addon.price
                                ? `${addon.name} (+${inr(addon.price)})`
                                : addon.name,
                            )
                            .join(", ")}
                        </span>
                      )}
                      {notification.type === "booking" && item.price > 0 && (
                        <span className="pl-4 font-semibold">
                          Service price: {inr(item.price)}
                        </span>
                      )}
                    </span>
                  ))}

                  {extraItems > 0 && (
                    <span className="text-[10px] font-medium text-neutral-400">
                      +{extraItems} more item{extraItems > 1 ? "s" : ""}
                    </span>
                  )}
                </span>
              )}

              {(meta.total !== undefined || meta.amount !== undefined) && (
                <span className="mt-2 flex flex-wrap items-center gap-1.5">
                  {meta.amount !== undefined && (
                    <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-100">
                      {inr(meta.amount)} received
                    </span>
                  )}
                  {meta.total !== undefined && (
                    <span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold text-neutral-700">
                      Order {inr(meta.total)}
                    </span>
                  )}
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-400">
                    View
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => toast.dismiss(id)}
              className="absolute right-2 top-2 rounded-full p-1 text-neutral-300 transition hover:bg-neutral-100 hover:text-neutral-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ),
        { duration: 7000 },
      );

      systemAlert(notification);
    });
  };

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

      const list = Array.isArray(data.notifications)
        ? data.notifications
        : [];

      setFeed({
        notifications: list,
        unread: Number(data.unread || 0),
      });

      /* Which of these rows the previous poll had not seen yet. */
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

    seenIdsRef.current = null;

    load();

    const timer = window.setInterval(load, 20000);

    /* Coming back to the tab is the moment the owner wants fresh news. */
    window.addEventListener("focus", load);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [canViewNotifications, load, pathname]);

  /* The unread count rides along in the tab title, so it stays visible
     even when the header itself is scrolled away or the tab is parked. */
  useEffect(() => {
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title || "ForkKit";
    }

    document.title =
      feed.unread > 0
        ? `(${feed.unread}) ${baseTitleRef.current}`
        : baseTitleRef.current;
  }, [feed.unread]);

  /* Close either dropdown on any outside click. */
  useEffect(() => {
    const onDocClick = (event) => {
      if (bellRef.current && !bellRef.current.contains(event.target)) {
        setBellOpen(false);
      }

      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", onDocClick);

    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const openBell = () => {
    setBellOpen((open) => !open);
    setProfileOpen(false);
  };

  const openProfile = () => {
    setProfileOpen((open) => !open);
    setBellOpen(false);
  };

  const logout = async () => {
    let cleanupError = null;

    try {
      const registration = "serviceWorker" in navigator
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
              data.error || "Could not remove this device's notification subscription",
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

  /*
   * Tapping a row reads it (and only it) and follows its link - the link
   * is the record's own deep link, so the full order opens, not a list.
   * Navigation leads; the badge refresh trails it.
   */
  const openNotification = async (notification) => {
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

  const markAllRead = async () => {
    /*
     * Clear the dropdown in place first, so the tap looks instant - the
     * server round-trip then confirms or restores. A silent failure here
     * used to make the button feel dead, so any failure is now announced.
     */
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

    /* Either way, re-sync: restores the badge on failure, confirms on success. */
    await load();
  };

  const metaItems = (meta, notificationType) => {
    const list = Array.isArray(meta?.items) ? meta.items : [];

    if (!list.length) return null;

    const shown = list.slice(0, notificationType === "booking" ? 8 : 3);

    const extra = Math.max(
      0,
      Number(meta?.itemsCount ?? list.length) - shown.length,
    );

    return (
      <div className="mt-1.5 space-y-0.5 rounded-lg bg-white/70 px-2 py-1.5 ring-1 ring-neutral-100">
        {shown.map((item, index) => (
          <div
            key={index}
            className="grid gap-0.5 text-[11px] leading-snug text-neutral-600"
          >
            <p>
              <span className="mr-1 font-semibold text-neutral-800">
                {Number(item.qty) || 1}×
              </span>
              <span className="font-medium text-neutral-800">{item.name}</span>
            </p>
            {item.variantLabel && (
              <p className="pl-4">{item.variantLabel}</p>
            )}
            {item.duration && (
              <p className="pl-4">
                Duration: {item.duration}
                {Number.isFinite(Number(item.duration)) ? " min" : ""}
              </p>
            )}
            {item.addons?.length > 0 && (
              <p className="pl-4">
                Add-ons:{" "}
                {item.addons
                  .map((addon) =>
                    addon.price
                      ? `${addon.name} (+${inr(addon.price)})`
                      : addon.name,
                  )
                  .join(", ")}
              </p>
            )}
            {notificationType === "booking" && item.price > 0 && (
              <p className="pl-4 font-semibold">
                Service price: {inr(item.price)}
              </p>
            )}
          </div>
        ))}

        {extra > 0 && (
          <p className="text-[10px] font-medium text-neutral-400">
            +{extra} more item{extra > 1 ? "s" : ""}
          </p>
        )}
      </div>
    );
  };

  return (
    <header className="relative z-20 flex h-14 w-full shrink-0 flex-nowrap items-center justify-between gap-2 border-b border-neutral-200 bg-white/95 px-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur sm:px-5">
      {/* LEFT - menu (mobile), page icon + page name */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenuClick}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 shadow-sm transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary active:scale-95 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <span className={`${isDashboard ? "hidden sm:flex" : "flex"} h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm`}>
          <PageIcon className="h-4 w-4" />
        </span>

        <span className={`${isDashboard ? "hidden sm:block" : "block"} min-w-0`}>
          <span className="flex items-center gap-2">
            <h1 className="truncate text-sm font-bold leading-tight tracking-tight text-neutral-900 sm:text-[15px]">
              {title}
            </h1>
          </span>

          {subtitle?.text && (
            <p className="truncate text-[10px] font-medium leading-tight text-neutral-500">
              {subtitle.text}
            </p>
          )}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        {/* Primary create action published by catalog / customer pages. */}
        {headerAction && (
          <>
            <button
              type="button"
              onClick={headerAction.onClick}
              disabled={headerAction.disabled}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-2 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 sm:px-2.5"
              title={headerAction.label}
              aria-label={headerAction.label}
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{headerAction.label}</span>
              <span className="sm:hidden">New</span>
            </button>
            <span
              aria-hidden="true"
              className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
            />
          </>
        )}

        {/* POS-only controls, published by the register while it is mounted. */}
        {posActions && (
          <>
            <button
              type="button"
              onClick={posActions.onHeldOrders}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
              title="Held orders"
              aria-label="Held orders"
            >
              <PauseCircle className="h-[17px] w-[17px]" />
              {posActions.heldCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                  {posActions.heldCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={posActions.onToggleFullscreen}
              className="hidden h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900 sm:flex"
              title={posActions.fullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label="Toggle fullscreen"
            >
              {posActions.fullscreen ? (
                <Shrink className="h-[17px] w-[17px]" />
              ) : (
                <Expand className="h-[17px] w-[17px]" />
              )}
            </button>

            <span
              aria-hidden="true"
              className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
            />
          </>
        )}

        {/* NEW POS - the Orders page only */}
        {canUsePos && isOrdersPage && (
          <>
            <Link
              href="/business/orders?view=pos&newOrder=1"
              onClick={(event) => {
                if (posActions?.onNewOrder) {
                  event.preventDefault();
                  posActions.onNewOrder();
                }
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2 text-[11px] font-semibold text-primary-foreground transition hover:bg-primary/90"
              title="Start a new POS order"
            >
              <MonitorSmartphone className="h-3.5 w-3.5" />
              <span>New POS</span>
            </Link>

            <span
              aria-hidden="true"
              className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
            />
          </>
        )}

        {/* NOTIFICATIONS */}
        {canViewNotifications && (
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

                {pushState !== "enabled" && (
                  <div className="flex items-center justify-between gap-3 border-b border-neutral-100 bg-violet-50/70 px-4 py-2.5">
                    <p className="text-[11px] leading-snug text-violet-900">
                      {pushState === "unconfigured"
                        ? "Background notifications need server push setup."
                        : pushState === "denied"
                          ? "Notifications are blocked. Allow them in browser or device settings."
                          : pushState === "unsupported"
                              ? "Background alerts are unsupported here. On iPhone, use the Home Screen app on iOS 16.4+."
                            : "Get new order and booking alerts when this page is closed."}
                    </p>
                    {pushState === "default" && pushPublicKey && (
                      <button
                        type="button"
                        onClick={() => setPushPromptOpen(true)}
                        className="shrink-0 rounded-md bg-primary px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-violet-700"
                      >
                        Enable
                      </button>
                    )}
                  </div>
                )}

                {pushState === "enabled" && (
                  <div className="border-b border-neutral-100 px-4 py-2.5">
                    <button
                      type="button"
                      onClick={sendPushTest}
                      disabled={pushBusy}
                      className="text-xs font-semibold disabled:opacity-60 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      {pushBusy
                        ? "Sending test…"
                        : "Send test notification"}
                    </button>
                    <p
                      role="status"
                      className="mt-1 text-[11px] text-neutral-500"
                    >
                      {pushTestMessage ||
                        "A test-only alert will arrive in about 12 seconds. No order or regular notification is created."}
                    </p>
                  </div>
                )}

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
                          {/* unread accent bar on the left edge */}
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
              </div>
            </div>
          )}
        </div>
        )}

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
        />

        {/* PROFILE */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={openProfile}
            className={`flex items-center justify-center rounded-full p-0.5 transition ${
              profileOpen
                ? "ring-2 ring-primary/30 ring-offset-1"
                : "hover:bg-neutral-100 hover:ring-2 hover:ring-neutral-200 hover:ring-offset-1"
            }`}
            aria-label="Account"
          >
            <span className="relative rounded-full bg-primary p-[2px] text-primary-foreground">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {initialsOf(user?.name)}
              </span>
            </span>
          </button>

          {profileOpen && (
            <div className="fixed right-2 top-16 z-50 sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-64">
              <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl shadow-neutral-900/10">
                {/* identity card */}
                <div className="border-b border-neutral-100 bg-gradient-to-br from-orange-50 via-rose-50 to-fuchsia-50 px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold text-white ring-2 ring-white">
                      {initialsOf(user?.name)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-neutral-900">
                        {user?.name}
                      </p>

                      <span className="mt-0.5 inline-flex rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-neutral-600 ring-1 ring-neutral-200">
                        {user?.role}
                      </span>
                    </div>
                  </div>

                  {tenant?.name && (
                    <p className="mt-2 truncate text-[11px] text-neutral-500">
                      {tenant.name}
                    </p>
                  )}
                </div>

                <div className="p-1.5">
                  <Link
                    href="/business/settings"
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    onClick={() => setProfileOpen(false)}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-100">
                      <Settings className="h-3.5 w-3.5 text-neutral-500" />
                    </span>
                    <span className="min-w-0 flex-1">Settings</span>
                  </Link>


                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100">
                      <LogOut className="h-3.5 w-3.5" />
                    </span>
                    Log out
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {isDashboard && (
        <Link
          href="/business"
          className="absolute left-1/2 top-2 z-10 -translate-x-1/2 lg:hidden"
          aria-label="Indocia dashboard"
        >
          <span className="inline-flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-primary text-primary-foreground shadow-lg">
            <img
              src="/indocia.webp?v=2"
              alt="Indocia"
              className="h-12 w-28 rounded-xl object-cover"
            />
          </span>
        </Link>
      )}



      <Dialog
        open={pushPromptOpen}
        onOpenChange={(open) => {
          if (!open) {
            dismissPushPrompt();
          } else {
            setPushPromptOpen(true);
          }
        }}
      >
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 sm:mx-0">
              <BellRing className="h-6 w-6" />
            </span>
            <DialogTitle className="text-center sm:text-left">
              Get business alerts
            </DialogTitle>
            <DialogDescription className="text-center sm:text-left">
              Receive new order, booking and payment notifications even when
              this page is in the background. Your browser will ask you to
              allow notifications.
              <span className="mt-2 block text-xs">
                On iPhone, add this website to your Home Screen first to
                receive background alerts.
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={dismissPushPrompt}
              disabled={pushBusy}
              className="h-9 rounded-md border px-4 text-sm font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
            >
              Not now
            </button>
            <button
              type="button"
              onClick={enablePushNotifications}
              disabled={pushBusy}
              className="h-9 rounded-md bg-primary px-4 text-sm font-semibold disabled:opacity-50 text-primary-foreground hover:bg-primary/90"
            >
              {pushBusy ? "Enabling..." : "Enable notifications"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
