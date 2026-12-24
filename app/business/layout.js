"use client";
import {
  endBusinessSession,
  moveStoredBusinessToken,
} from "@/lib/auth/business-session";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  Store,
  FolderTree,
  X,
  ReceiptText,
  Users,
  Armchair,
  Boxes,
  ChartColumn,
  Building2,
  Contact,
  UserRound,
  Sparkles,
  ShieldOff,
  Gift,
  Wallet,
  Crown,
  Activity,
  RotateCcw,
  Headset,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  UtensilsCrossed,
  Scissors,
  HeartPulse,
  BedDouble,
  ChevronsLeftRight,
  ChevronsRightLeft,
  MonitorSmartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import LoadingScreen from "@/components/common/loading-screen";
import { getTenantUrl } from "@/lib/business/navigation";
import { toDisplayName } from "@/lib/core/display-name";
import { useTenantStore } from "@/lib/business/tenant-store";
import {
  useOutletStore,
  loadSavedOutletId,
  saveOutletId,
} from "@/lib/business/outlet-context";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { getDayShifts, WEEK_DAYS } from "@/lib/business/business-hours";
import { isAlwaysOpenTemplate } from "@/lib/business/business-capabilities";
import { isAccommodationBusiness } from "@/lib/bookings/accommodation";
import { getIndustry } from "@/lib/business/industries";
import { canAccess } from "@/lib/auth/permissions";
import { canAccessBusinessRoute } from "@/lib/auth/business-route-access";
import { resolveReturnSettings } from "@/lib/business/return-settings";
import ActivityTracker from "@/components/analytics/ActivityTracker";
import BusinessErrorTracker from "@/components/analytics/BusinessErrorTracker";
import AppHeader from "@/components/business/header/app-header";
import { RequiredPinDialog } from "@/components/business/auth/login-pin";
import NavGroup from "@/components/business/layout/nav-group";
import { useSidebarCompact } from "@/hooks/use-sidebar-compact";
import { FeatureStory } from "@/components/business/features/feature-story";
import { StoryRing } from "@/components/business/features/story-ring";
import { getBusinessHighlights } from "@/components/common/feature-highlights";

const BUSINESS_PAGE_NAMES = {
  activity: "Activity",
  categories: "Categories",
  "customer-support": "Customer Support",
  customers: "Customers",
  features: "Features",
  inventory: "Inventory",
  invoices: "Invoices",
  marketing: "Marketing",
  membership: "Membership",
  outlets: "Outlets",
  returns: "Returns",
  resources: "Resources",
  settings: "Settings",
  wallet: "Wallet",
};

function getBusinessPageName(pathname, tenant, user) {
  const [section, ...nestedSegments] = pathname
    .split("/")
    .filter(Boolean)
    .slice(1);

  if (!section) return "Dashboard";
  if (section === "products") {
    return isServiceTemplate(tenant?.template) ? "Services" : "Products";
  }
  if (section === "orders") {
    return isServiceTemplate(tenant?.template) ? "Appointments" : "Orders";
  }
  if (section === "team") {
    return user?.role === "staff" ? "My earnings" : "Team & Staff";
  }
  if (section === "coupons") return "Referral Rewards";
  if (section === "customers" && nestedSegments.length > 0) {
    return "Customer Details";
  }

  return (
    BUSINESS_PAGE_NAMES[section] ||
    section
      .replace(/-/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

export default function BusinessLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [ready, setReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [compact, toggleCompact] = useSidebarCompact();

  /*
   * Browser fullscreen (the POS register's fullscreen button) hides the left
   * menu so the page uses the whole width.
   */
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));

    onChange();
    document.addEventListener("fullscreenchange", onChange);

    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const [permissions, setPermissions] = useState([]);
  const [suspended, setSuspended] = useState(null);

  const tenantType = String(
    tenant?.template || tenant?.industry || "",
  ).toLowerCase();

  const BUSINESS_TYPE_ICONS = {
    food: UtensilsCrossed,
    retail: Store,
    beauty: Scissors,
    health: HeartPulse,
    spaces: BedDouble,
    everyday: Store,
  };

  const BusinessIcon =
    BUSINESS_TYPE_ICONS[getIndustry(tenantType)?.group] ||
    (isServiceTemplate(tenantType) ? Scissors : Store);

  /* Status line follows the tenant's working hours and business type. */
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);

    return () => clearInterval(timer);
  }, []);

  const industryGroup = getIndustry(tenantType)?.group;

  const activityNoun =
    industryGroup === "beauty" ||
    industryGroup === "health" ||
    isServiceTemplate(tenantType)
      ? "Appointments"
      : industryGroup === "spaces" ||
          ["hotel", "guest_house", "guest-house", "coworking"].includes(
            tenantType,
          )
        ? "Bookings"
        : "Orders";

  const dayKeys = WEEK_DAYS.map(({ key }) => key);

  const hasHoursConfigured = Boolean(
    tenant?.businessHours &&
    (tenant.businessHours.open ||
      tenant.businessHours.close ||
      dayKeys.some((key) => Boolean(tenant.businessHours[key]))),
  );

  const timeToMinutes = (value) => {
    const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/);

    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };

  const shifts = hasHoursConfigured
    ? getDayShifts(tenant.businessHours, now)
    : [];

  const minutesNow = now.getHours() * 60 + now.getMinutes();

  const isOpenNow =
    !hasHoursConfigured ||
    isAlwaysOpenTemplate(tenantType) ||
    shifts.some(({ open, close }) => {
      const start = timeToMinutes(open);
      const end = timeToMinutes(close);

      if (start === null || end === null) return false;

      // A close earlier than open means the shift runs past midnight.
      return end > start
        ? minutesNow >= start && minutesNow < end
        : minutesNow >= start || minutesNow < end;
    });

  const openStorefront = () => {
    if (typeof window === "undefined" || !tenant?.slug) return;
    window.open(getTenantUrl(tenant.slug), "_blank", "noopener,noreferrer");
  };

  /* Outlet context switch state */
  const outletId = useOutletStore((s) => s.outletId);

  const outlets = useOutletStore((s) => s.outlets);

  /*
   * Single-outlet businesses have no rows in the outlets table, so fall back
   * to the tenant profile to still show the current outlet details.
   */
  const displayOutlets =
    outlets.length > 0
      ? outlets
      : tenant?.name
        ? [
            {
              id: "default",
              address: tenant.address,
            },
          ]
        : [];

  const setOutletId = useOutletStore((s) => s.setOutletId);

  const setOutlets = useOutletStore((s) => s.setOutlets);

  useEffect(() => {
    if (!pathname || pathname == undefined) return;

    if (pathname === "/business/login") {
      /*
       * Login is public. Keep the dashboard gate unarmed and drop any stale
       * identity from a previous session, otherwise the route guard would
       * bounce an unauthenticated visitor straight back to /business.
       */
      setReady(false);
      setUser(null);
      setTenant(null);
      setPermissions([]);
      setSuspended(null);
      return;
    }
    const t =
      typeof window !== "undefined"
        ? localStorage.getItem("indocia-token")
        : null;
    const storedUser = localStorage.getItem("indocia-user");
    let currentUser = null;

    try {
      currentUser = storedUser ? JSON.parse(storedUser) : null;
    } catch {
      localStorage.removeItem("indocia-user");
    }

    const businessRoles = ["owner", "manager", "staff", "super_admin"];

    if (!t || !businessRoles.includes(currentUser?.role)) {
      router.replace("/business/login");
      return;
    } else {
      moveStoredBusinessToken();
      fetch("/api/business/me", {
        headers: { Authorization: `Bearer ${t}` },
      }).then(async (r) => {
        if (!r.ok) {
          /*
           * A suspended business is refused by /business/me with a
           * 403 + error:"tenant_suspended". Show the reason instead of
           * bouncing to login, so the owner knows to contact support
           * rather than thinking their password broke. The token is
           * kept so restoring access brings them straight back.
           */
          if (r.status === 403) {
            const body = await r.json().catch(() => ({}));

            if (body?.error === "tenant_suspended") {
              setSuspended({
                message:
                  body.message ||
                  "This store is currently unavailable. Please contact Indocia support.",
                since: body.suspendedAt || null,
              });
              return;
            }
          }

          localStorage.removeItem("indocia-token");
          endBusinessSession();
          router.replace("/business/login");
          return;
        }
        const d = await r.json();
        setUser(d.user);
        setTenant(d.tenant);
        setPermissions(
          Array.isArray(d.user?.permissions) ? d.user.permissions : [],
        );
        useTenantStore.getState().setTenant(d.tenant);

        /*
         * Load this tenant's outlets for the context switcher (only
         * shown when the multi-outlet module is on and there are 2+).
         */
        const modules = Array.isArray(d.tenant?.enabledModules)
          ? d.tenant.enabledModules
          : [];

        if (modules.includes("multiOutlet")) {
          fetch("/api/business/outlets", {
            headers: { Authorization: `Bearer ${t}` },
          })
            .then((res) => (res.ok ? res.json() : { outlets: [] }))
            .then((result) => {
              const list = (result.outlets || []).filter(
                (o) => o.isActive !== false,
              );

              setOutlets(list);

              const saved = loadSavedOutletId(d.tenant?.slug);

              setOutletId(
                saved === "all" || list.some((o) => o.id === saved)
                  ? saved
                  : "all",
              );
            })
            .catch(() => {});
        } else {
          setOutlets([]);

          setOutletId("all");
        }

        setReady(true);
      });
    }
  }, [pathname]);

  useEffect(() => {
    if (!pathname) return;
    if (pathname === "/business/login") {
      document.title = "Business Login | Indocia";
      return;
    }

    const businessName = toDisplayName(tenant?.name) || "Business";
    const pageName = getBusinessPageName(pathname, tenant, user);
    document.title = `${pageName} | ${businessName} | Indocia`;
  }, [pathname, tenant?.name, tenant?.template, user?.role]);

  // Auto-close on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  /*
   * One gate for every business page. The sidebar hides links a user cannot
   * use, but that is only cosmetic - this uses the authoritative role and
   * permissions from /business/me to bounce deep links and typed URLs before
   * the page content is rendered. See lib/auth/business-route-access.js for the
   * route -> role/permission map (deny-by-default for unknown routes).
   */
  useEffect(() => {
    if (!ready || !pathname) return;

    /* `ready` is only set after /business/me, so a missing user is a broken session. */
    if (!user) {
      localStorage.removeItem("indocia-token");
      localStorage.removeItem("indocia-user");
      localStorage.removeItem("indocia-tenant");
      router.replace("/business/login");
      return;
    }

    if (pathname !== "/business" && !canAccessBusinessRoute(pathname, user)) {
      router.replace("/business");
    }
  }, [ready, pathname, user, router]);

  // Lock body scroll while mobile sidebar open
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = sidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  if (pathname === "/business/login") return <>{children}</>;

  /*
   * Suspended by the platform. Takes over the whole shell - there is
   * no point rendering a nav whose every link would 403. The token is
   * deliberately left in localStorage so a restore drops the owner
   * straight back into a working dashboard.
   */
  if (suspended) {
    return (
      <div className="dashboard-scope flex min-h-[100dvh] items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger-surface">
            <ShieldOff className="h-7 w-7 text-danger" />
          </div>

          <h1 className="mt-6 text-2xl font-bold text-foreground">
            This store is unavailable
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {suspended.message}
          </p>

          <p className="mt-4 text-xs text-muted-foreground">
            Your data is safe and will be here when access is restored.
          </p>

          <div className="mt-7 flex items-center justify-center gap-3">
            <Link
              href="/legal/contact"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Contact support
            </Link>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Check again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!ready)
    return (
      <LoadingScreen
        title="Loading dashboard..."
        subtitle="Fetching your account"
      />
    );

  /* Keep the page hidden while the effect above performs the redirect. */
  if (!canAccessBusinessRoute(pathname, user))
    return (
      <LoadingScreen
        title="Checking access..."
        subtitle="Taking you back to the dashboard"
      />
    );

  const logout = () => {
    endBusinessSession();
    localStorage.clear();
    router.replace("/business/login");
  };

  /*
   * Feature gating for nav items: only features activated on the
   * Features page appear in the sidebar. The server-resolved set
   * comes from /business/me (tenants.enabledModules mirrors the
   * feature_activations table).
   */
  const highlights = getBusinessHighlights(tenant);
  const industryLabel = getIndustry(tenant?.industry)?.label;

  const enabledModules = Array.isArray(tenant?.enabledModules)
    ? tenant.enabledModules
    : [];

  const hasModule = (key) => enabledModules.includes(key);

  /*
   * Hotels and guest houses manage rooms without the bookings add-on, so
   * their Resources menu must not be gated on that feature. The API keeps
   * the same exception.
   */
  const isAccommodation = isAccommodationBusiness(tenant);

  const NavItem = ({ href, icon: Icon, children, sub = false }) => {
    /* Belt-and-braces: never render a link this user cannot follow. */
    if (!canAccessBusinessRoute(href, user)) return null;

    /* A page inside a section (a customer, an order) keeps its menu item lit; the dashboard is only itself. */
    const active =
      pathname === href || (href !== "/business" && pathname?.startsWith(`${href}/`));
    return (
      <Link
        href={href}
        title={compact ? String(children) : undefined}
        className={`flex flex-1 items-center gap-3 rounded-lg py-2.5 text-sm font-medium transition-colors lg:group-data-[compact=true]/shell:justify-center lg:group-data-[compact=true]/shell:px-0 ${
          sub ? "pl-9 pr-4 lg:group-data-[compact=true]/shell:pl-0" : "px-4"
        } ${
          active
            ? "bg-primary/10 text-primary font-semibold"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate lg:group-data-[compact=true]/shell:sr-only">
          {children}
        </span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 lg:group-data-[compact=true]/shell:hidden" />
      </Link>
    );
  };

  /* Called as a function (not as <Component/>) so the group keeps its open/closed state between renders.
     A main menu with sub menus: items are [href, icon, label] (false = not available). Empty groups vanish. */
  const navMenu = ({ icon, label, items }) => {
    const shown = items.filter(Boolean).filter(([href]) => canAccessBusinessRoute(href, user));
    if (!shown.length) return null;
    const inGroup = shown.some(([href]) => pathname === href || pathname?.startsWith(`${href}/`));
    return (
      <NavGroup
        icon={icon}
        label={label}
        active={inGroup}
        pathname={pathname}
        items={shown.map(([href, itemIcon, itemLabel]) => ({ href, icon: itemIcon, label: itemLabel }))}
      >
        {shown.map(([href, itemIcon, itemLabel]) => (
          <NavItem key={href} href={href} icon={itemIcon} sub>
            {itemLabel}
          </NavItem>
        ))}
      </NavGroup>
    );
  };

  const isService = isServiceTemplate(tenant?.template);

  /* Same rule as the header's New POS button. */
  const canUsePos =
    ["owner", "manager", "super_admin"].includes(String(user?.role || "").toLowerCase()) ||
    (canAccess(permissions, "orders", "read") &&
      canAccess(permissions, "orders", "create") &&
      canAccess(permissions, "orders", "edit") &&
      canAccess(permissions, "products", "read"));

  return (
    <div
      data-compact={compact}
      data-fullscreen={fullscreen}
      className="group/shell dashboard-scope min-h-[100dvh] bg-background pb-[env(safe-area-inset-bottom)] text-foreground"
    >
      {/* Reports dashboard page views for tenant activity analytics. */}
      <ActivityTracker />
      <BusinessErrorTracker />

      {/* Backdrop (mobile only) */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-40 animate-in fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r flex flex-col transform transition-[transform,width] duration-200 ease-out lg:group-data-[compact=true]/shell:w-16 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 lg:group-data-[fullscreen=true]/shell:hidden`}
      >
        {/* Sits half over the menu's edge, just below the page header. */}
        <button
          type="button"
          onClick={toggleCompact}
          className="absolute right-0 top-14 z-10 hidden h-7 w-7 translate-x-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-md transition hover:bg-muted hover:text-foreground lg:flex"
          aria-label={compact ? "Expand menu" : "Compact menu"}
          title={compact ? "Expand menu" : "Compact menu"}
        >
          {compact ? (
            <ChevronsLeftRight className="h-4 w-4" />
          ) : (
            <ChevronsRightLeft className="h-4 w-4" />
          )}
        </button>
        <div className="border-b border-neutral-200 px-4 py-3 lg:group-data-[compact=true]/shell:px-2">
          <div className="mb-4 flex items-center justify-between gap-2 lg:group-data-[compact=true]/shell:flex-col">
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setStoryOpen(true);
              }}
              className="relative flex h-12 w-[8.5rem] shrink-0 items-center justify-center rounded-2xl transition hover:bg-primary/10 lg:group-data-[compact=true]/shell:h-10 lg:group-data-[compact=true]/shell:w-10"
              aria-label={`See ${highlights.length} Indocia features`}
              title="See Indocia features"
            >
              <StoryRing
                count={highlights.length}
                width={136}
                height={48}
                radius={15}
                className="lg:group-data-[compact=true]/shell:hidden"
              />
              <StoryRing
                count={highlights.length}
                width={40}
                height={40}
                radius={12}
                className="hidden lg:group-data-[compact=true]/shell:block"
              />
              <span className="flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-primary shadow-lg lg:group-data-[compact=true]/shell:hidden">
                <img
                  src="/indocia.webp?v=2"
                  alt=""
                  className="h-12 w-28 rounded-xl object-cover"
                />
              </span>
              <img
                src="/indocia_logo.webp"
                alt=""
                className="hidden h-8 w-8 rounded-lg object-cover lg:group-data-[compact=true]/shell:block"
              />
            </button>
          </div>
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={openStorefront}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left lg:group-data-[compact=true]/shell:justify-center"
              aria-label={`View ${toDisplayName(tenant?.name) || "storefront"}`}
            >
              <span
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-primary ${
                  tenant?.logo ? "bg-white p-0.5" : "bg-primary/10 text-primary"
                }`}
              >
                {tenant?.logo ? (
                  <img
                    src={tenant.logo}
                    alt=""
                    className="h-full w-full rounded-xl object-contain"
                  />
                ) : (
                  <BusinessIcon className="h-5 w-5" />
                )}
                <span className="absolute -bottom-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full bg-white">
                  <span className="relative flex h-2 w-2">
                    {isOpenNow && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    )}

                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${isOpenNow ? "bg-emerald-500" : "bg-neutral-400"}`}
                    />
                  </span>
                </span>
              </span>

              <span className="min-w-0 lg:group-data-[compact=true]/shell:hidden">
                <span className="block truncate text-sm font-bold text-neutral-900">
                  {toDisplayName(tenant?.name) || "My store"}
                </span>
                <span
                  className={`mt-1 block text-[8px] font-bold uppercase tracking-wide ${isOpenNow ? "text-emerald-700" : "text-neutral-500"}`}
                >
                  {isOpenNow ? "LIVE" : "CLOSED"} • {!isOpenNow && "Pre-"}
                  {activityNoun}
                  {" Active"}{" "}
                </span>
              </span>
            </button>

            <button
              onClick={() => setSidebarOpen(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 shadow-sm transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary active:scale-95 lg:hidden"
              aria-label="Close menu"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          {displayOutlets.length > 1 ? (
            <div className="mt-2 lg:group-data-[compact=true]/shell:hidden">
              <span className="mb-1 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-neutral-400">
                <Building2 className="h-3 w-3 text-primary" />
                Outlet
              </span>
              <div className="relative">
                <select
                  value={outletId}
                  onChange={(event) => {
                    setOutletId(event.target.value);
                    saveOutletId(tenant?.slug, event.target.value);
                  }}
                  className="w-full appearance-none rounded-xl border border-neutral-200 bg-white py-1.5 pl-8 pr-7 text-[11px] font-semibold text-neutral-800 outline-none transition focus:border-primary/40"
                >
                  <option value="all">All outlets</option>
                  {displayOutlets.map((outlet) => (
                    <option key={outlet.id} value={outlet.id}>
                      {outlet.name}
                    </option>
                  ))}
                </select>
                <Building2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-primary" />
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              </div>
            </div>
          ) : displayOutlets[0]?.address ? (
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 lg:group-data-[compact=true]/shell:hidden">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <p className="truncate text-[11px] font-semibold text-neutral-800">
                Outlet: {displayOutlets[0].address}
              </p>
            </div>
          ) : null}
        </div>
        <nav className="mt-2 space-y-1 flex-1 overflow-y-auto px-4 lg:group-data-[compact=true]/shell:px-2">
          <NavItem href="/business" icon={LayoutDashboard}>
            Dashboard
          </NavItem>
          {navMenu({
            icon: Package,
            label: "Catalog",
            items: [
              canAccess(permissions, "products", "read") && ["/business/categories", FolderTree, "Categories"],
              canAccess(permissions, "products", "read") && ["/business/products", Package, isService ? "Services" : "Products"],
              canAccess(permissions, "inventory", "read") && hasModule("inventory") && ["/business/inventory", Boxes, "Inventory"],
              canAccess(permissions, "resources", "read") && (hasModule("bookings") || isAccommodation) && ["/business/resources", Armchair, "Resources"],
            ],
          })}
          {/* Returns appears only once the business has switched them on in Settings, so the menu matches what the storefront offers. */}
          {navMenu({
            icon: ClipboardList,
            label: "Sales",
            items: [
              canUsePos && ["/business/orders?view=pos&newOrder=1", MonitorSmartphone, "New POS"],
              canAccess(permissions, "orders", "read") && ["/business/orders", ClipboardList, isService ? "Appointments" : "Orders"],
              canAccess(permissions, "orders", "read") && resolveReturnSettings(tenant).enabled && ["/business/returns", RotateCcw, "Returns"],
              canAccess(permissions, "invoices", "read") && hasModule("invoices") && ["/business/invoices", ReceiptText, "Invoices"],
            ],
          })}
          {canAccess(permissions, "outlets", "read") &&
            hasModule("multiOutlet") && (
              <NavItem href="/business/outlets" icon={Building2}>
                Outlets
              </NavItem>
            )}
          {/*
           * Wallet, Membership and Referral Rewards are customer features, so they sit
           * under Customers as sub menus (indented). They still have their own routes and
           * feature/permission checks - and if Customers itself is not available they
           * show as normal top-level items instead of disappearing.
           *
           * Note the deliberate key asymmetry: the permission key is `wallet`
           * while the feature key is `customerWallet`. hasModule() reads the
           * feature mirror; canAccess() reads the permission grant.
           */}
          {navMenu({
            icon: Contact,
            label: "Customer Hub",
            items: [
              canAccess(permissions, "customers", "read") && hasModule("customers") && ["/business/customers", UserRound, "Customers"],
              canAccess(permissions, "wallet", "read") && hasModule("customerWallet") && ["/business/wallet", Wallet, "Wallet"],
              canAccess(permissions, "membership", "read") && hasModule("membership") && ["/business/membership", Crown, "Membership"],
              canAccess(permissions, "coupons", "read") && hasModule("coupons") && ["/business/coupons", Gift, "Referral Rewards"],
            ],
          })}
          {/*
           * "staff" is in the list on purpose: a staff member reaches
           * this page for the Attendance tab, so hiding it from them
           * would silently break their clock-in. The feature gate is
           * what hides the item from a tenant that hasn't paid.
           *
           * Staff cannot manage the team, so the label follows what they
           * can actually do here. Owners and managers keep the full name.
           */}
          {["owner", "manager", "staff", "super_admin"].includes(user?.role) &&
            hasModule("teams") && (
              <NavItem href="/business/team" icon={Users}>
                {user?.role === "staff" ? "My earnings" : "Team & Staff"}
              </NavItem>
            )}
          {/*
           * Settings moved into the header's profile dropdown; the sidebar
           * keeps the working surfaces only. Features left the nav list
           * too - billing is a destination, not a workflow step, so it
           * lives in the footer as its own banner right above Help.
           */}
          {["owner", "manager", "super_admin"].includes(user?.role) && (
            <NavItem href="/business/reports" icon={ChartColumn}>
              Reports
            </NavItem>
          )}
          {/*
            Activity is deliberately NOT behind hasModule("customers").
            What the badge counts (logins, failed attempts, storefront
            traffic) is what a business checks right after onboarding, and
            navs that only appear once a paid module is switched on leave the
            page unreachable for the businesses most likely to need it. The
            page itself renders the unlock prompt when the module is off, so
            the link is always safe to show.
          */}
          {canAccess(permissions, "customers", "read") && (
            <NavItem href="/business/activity" icon={Activity}>
              Activity
            </NavItem>
          )}
        </nav>
        <div className="border-t p-4 shrink-0 lg:group-data-[compact=true]/shell:p-2">
          {["owner", "manager", "super_admin"].includes(user?.role) && (
            <Link
              href="/business/features"
              title={compact ? "Features" : undefined}
              className={`mb-3 flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors lg:group-data-[compact=true]/shell:justify-center lg:group-data-[compact=true]/shell:px-0 ${
                pathname === "/business/features"
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-slate-200 bg-white text-slate-900 hover:border-primary/40 hover:bg-primary/5"
              }`}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 lg:group-data-[compact=true]/shell:sr-only">
                <span className="block">Features</span>
                <span
                  className={`block text-[10px] font-medium ${
                    pathname === "/business/features"
                      ? "text-primary/70"
                      : "text-slate-500"
                  }`}
                >
                  Plan &amp; add-on modules
                </span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 lg:group-data-[compact=true]/shell:hidden" />
            </Link>
          )}
          <Link
            href="/business/customer-support"
            title={compact ? "Help & Support" : undefined}
            className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-sm font-semibold shadow-sm transition-colors lg:group-data-[compact=true]/shell:justify-center lg:group-data-[compact=true]/shell:px-0 ${
              pathname === "/business/customer-support"
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-slate-200 bg-white text-slate-900 hover:border-primary/40 hover:bg-primary/5"
            }`}
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                pathname === "/business/customer-support"
                  ? "bg-primary/10 text-primary ring-1 ring-primary/10"
                  : "bg-primary/10 text-primary ring-1 ring-primary/10"
              }`}
            >
              <Headset className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1 lg:group-data-[compact=true]/shell:sr-only">
              <span className="block">Help &amp; Support</span>
              <span
                className={`block text-[11px] font-medium ${pathname === "/business/customer-support" ? "text-primary/70" : "text-slate-500"}`}
              >
                Get help on WhatsApp
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 lg:group-data-[compact=true]/shell:hidden" />
          </Link>
        </div>
      </aside>

      {/* MAIN HEADER - one merged bar for every page: hamburger (mobile),
          the page's icon + name on the left, the live notification bell and
          profile on the right. The old mobile logo bar folded into this. */}
      <FeatureStory
        open={storyOpen}
        onOpenChange={setStoryOpen}
        features={highlights}
        title={
          industryLabel
            ? `Indocia for ${industryLabel.toLowerCase()}`
            : "Indocia features"
        }
      />

      <div
        data-app-header
        className="sticky top-0 z-30 lg:ml-64 lg:group-data-[compact=true]/shell:ml-16 lg:group-data-[fullscreen=true]/shell:ml-0"
      >
        <AppHeader
          user={user}
          tenant={tenant}
          onLogout={logout}
          onMenuClick={() => setSidebarOpen(true)}
        />
      </div>

      {/* Main content */}
      <main className="lg:ml-64 lg:group-data-[compact=true]/shell:ml-16 lg:group-data-[fullscreen=true]/shell:ml-0 min-h-[calc(100dvh-3.5rem)] overflow-x-clip bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 lg:pb-6">
        {children}
      </main>

      <RequiredPinDialog
        open={user?.hasLoginPin === false}
        onSaved={() => setUser((current) => ({ ...current, hasLoginPin: true }))}
      />
    </div>
  );
}
