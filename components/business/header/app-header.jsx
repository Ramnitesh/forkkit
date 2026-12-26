"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Menu, Settings } from "lucide-react";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { canAccess } from "@/lib/auth/permissions";
import { getBusinessPageMeta } from "@/components/business/header/page-meta";
import AlertsOffNotice from "@/components/business/header/alerts-off-notice";
import usePushNotifications from "@/components/business/header/use-push-notifications";
import useHeaderSlots from "@/components/business/header/use-header-slots";
import useRingtone from "@/components/business/header/use-ringtone";
import useNotificationFeed from "@/components/business/header/use-notification-feed";
import HeaderActions from "@/components/business/header/header-actions";
import RefreshButton from "@/components/business/header/refresh-button";
import NotificationBell from "@/components/business/header/notification-bell";
import ProfileMenu from "@/components/business/header/profile-menu";
import PushPromptDialog from "@/components/business/header/push-prompt-dialog";
import { toTitleCase } from "@/lib/core/title-case.mjs";

export { getBusinessPageMeta };

export default function AppHeader({ user, tenant, onLogout, onMenuClick }) {
  const pathname = usePathname();
  const router = useRouter();

  const [bellOpen, setBellOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const bellRef = useRef(null);
  const profileRef = useRef(null);

  const serviceTemplate = isServiceTemplate(tenant?.template);
  const page = getBusinessPageMeta(pathname || "");
  const PageIcon = page.icon;
  const isTeamPage = /^\/business\/team\/?$/.test(pathname || "");
  /* A staff member opens the team page for their own earnings and attendance, not to manage a team. */
  const title = isTeamPage && user?.role === "staff" ? "My earnings" : serviceTemplate && page.service ? page.service : page.name;
  const isDashboard = /^\/business\/?$/.test(pathname || "");
  const isOrdersPage = /^\/business\/orders\/?$/.test(pathname || "");
  const isSettingsPage = /^\/business\/settings(?:\/|$)/.test(pathname || "");

  const canViewNotifications =
    canAccess(user?.permissions, "orders", "read") ||
    canAccess(user?.permissions, "customers", "read");

  const push = usePushNotifications({ user, canViewNotifications, onLogout });
  const { subtitle, posActions, headerAction, refreshAction } = useHeaderSlots();

  /*
   * POS permissions.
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

  const { ding, stopRing } = useRingtone({ isDashboard });
  const { feed, openNotification, markAllRead } = useNotificationFeed({
    canViewNotifications,
    title,
    router,
    ding,
    stopRing,
    bellOpen,
    setBellOpen,
    currentUserId: user?.id,
  });

  /*
   * Close dropdowns on outside click.
   */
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

  /*
   * Opening the notification bell immediately stops the ringtone.
   */
  const openBell = () => {
    stopRing();

    setBellOpen((open) => !open);
    setProfileOpen(false);
  };

  const openProfile = () => {
    setProfileOpen((open) => !open);
    setBellOpen(false);
  };

  return (
    <>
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

          <span
            className={`${isDashboard ? "hidden sm:flex" : "flex"} h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm`}
          >
            <PageIcon className="h-4 w-4" />
          </span>

          <span
            className={`${isDashboard ? "hidden sm:block" : "block"} min-w-0`}
          >
            <span className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold leading-tight tracking-tight text-neutral-900 sm:text-[15px]">
                {toTitleCase(title)}
              </h1>
            </span>

            {subtitle?.text && (
              <p className="truncate text-[10px] font-medium leading-tight text-neutral-500">
                {subtitle.text}
              </p>
            )}
          </span>

          <RefreshButton refreshAction={refreshAction} />
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <HeaderActions
            headerAction={headerAction}
            posActions={posActions}
            canUsePos={canUsePos}
            isOrdersPage={isOrdersPage}
            tenantId={tenant?.id}
            tenant={tenant}
          />

          {/* NOTIFICATIONS */}
          {canViewNotifications && (
            <NotificationBell
              bellRef={bellRef}
              bellOpen={bellOpen}
              openBell={openBell}
              feed={feed}
              markAllRead={markAllRead}
              openNotification={openNotification}
              push={push}
              previewRing={() => ding({ urgent: false })}
              closeBell={() => setBellOpen(false)}
            />
          )}

          {/* SETTINGS */}
          {!isSettingsPage && (
            <Link
              href="/business/settings"
              onClick={() => {
                setBellOpen(false);
                setProfileOpen(false);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="h-[18px] w-[18px]" />
            </Link>
          )}

          {/* PROFILE */}
          <ProfileMenu
            user={user}
            profileRef={profileRef}
            profileOpen={profileOpen}
            openProfile={openProfile}
            setProfileOpen={setProfileOpen}
            logout={push.logout}
          />
        </div>

        {/* DASHBOARD LOGO */}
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

        {/* PUSH NOTIFICATION PROMPT */}
        <PushPromptDialog push={push} />
      </header>
      {canViewNotifications && <AlertsOffNotice push={push} />}
    </>
  );
}
