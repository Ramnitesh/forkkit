/**
 * Client-safe route policy for the business dashboard.
 *
 * Every /business/** page goes through this map in the dashboard layout, so a
 * user cannot bypass the sidebar by typing a URL (or following a deep link).
 * Keep the permission keys in sync with the sidebar conditions in
 * app/business/layout.js and the server-side checks in the API routes.
 *
 * Rules are deny-by-default inside /business: a route that is not listed here
 * is not reachable until it is deliberately added.
 */

import { hasPermission } from "./permissions";

const ALL_BUSINESS_ROLES = ["owner", "manager", "staff", "super_admin"];

/* Manager keeps full dashboard access; owner-only actions stay in the APIs. */
const PRIVILEGED_ROLES = ["owner", "manager", "super_admin"];

/*
 * Public entry points inside the dashboard namespace. These must be allowed
 * before any role check: on the login screen there is deliberately no user yet,
 * so treating it as protected makes the layout bounce login -> dashboard ->
 * login forever.
 */
const PUBLIC_BUSINESS_ROUTES = ["/business/login"];

const RULES = [
  { path: "/business", roles: ALL_BUSINESS_ROLES, label: "Dashboard" },

  { path: "/business/activity", permission: "customers", label: "Activity" },
  { path: "/business/categories", permission: "products", label: "Categories" },
  { path: "/business/coupons", permission: "coupons", label: "Referral Rewards" },
  {
    path: "/business/customers",
    permission: "customers",
    includeChildren: true,
    label: "Customers",
  },
  {
    path: "/business/customer-support",
    roles: ALL_BUSINESS_ROLES,
    label: "Help & Support",
  },
  { path: "/business/features", roles: PRIVILEGED_ROLES, label: "Features" },
  { path: "/business/inventory", permission: "inventory", label: "Inventory" },
  { path: "/business/invoices", permission: "invoices", label: "Invoices" },
  {
    path: "/business/marketing",
    roles: PRIVILEGED_ROLES,
    label: "Marketing",
  },
  {
    path: "/business/membership",
    permission: "membership",
    label: "Membership",
  },
  { path: "/business/outlets", permission: "outlets", label: "Outlets" },
  { path: "/business/orders", permission: "orders", label: "Orders" },
  { path: "/business/products", permission: "products", label: "Products" },
  { path: "/business/resources", permission: "resources", label: "Resources" },
  { path: "/business/reports", roles: PRIVILEGED_ROLES, label: "Reports" },
  { path: "/business/returns", permission: "orders", label: "Returns" },
  {
    path: "/business/settings",
    roles: ALL_BUSINESS_ROLES,
    label: "Settings",
  },
  {
    path: "/business/team",
    includeChildren: true,
    roles: ALL_BUSINESS_ROLES,
    label: "Team & Staff",
  },
  { path: "/business/wallet", permission: "wallet", label: "Wallet" },
];

function normalizePath(pathname) {
  if (typeof pathname !== "string") return "";

  const [path] = pathname.split(/[?#]/, 1);

  if (path.length > 1 && path.endsWith("/")) return path.replace(/\/+$/, "");

  return path;
}

/** Find the policy rule for a pathname, or null when the route is unknown. */
export function resolveBusinessRouteRule(pathname) {
  const path = normalizePath(pathname);

  for (const rule of RULES) {
    if (path === rule.path) return rule;

    if (rule.includeChildren && path.startsWith(`${rule.path}/`)) {
      return rule;
    }
  }

  return null;
}

/**
 * Can `user` open this business page?
 *
 * `user` is the payload from /api/business/me, so it carries both the role
 * and the effective (action-qualified) permission list.
 */
export function canAccessBusinessRoute(pathname, user) {
  const path = normalizePath(pathname);

  /* Guard is scoped to the dashboard; other areas have their own rules. */
  if (!path.startsWith("/business")) return true;

  /* Login is public - it has to be reachable with no session at all. */
  if (PUBLIC_BUSINESS_ROUTES.includes(path)) return true;

  const rule = resolveBusinessRouteRule(path);

  /* Unknown dashboard route: fail closed. */
  if (!rule) return false;

  if (rule.roles && !rule.roles.includes(user?.role)) return false;

  if (rule.permission && !hasPermission(user, rule.permission, "read")) {
    return false;
  }

  return true;
}
