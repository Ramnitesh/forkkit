/**
 * Permission catalog for business users.
 *
 * Roles:
 *   - owner / super_admin: everything, always.
 *   - manager: everything except owner-only areas (team management,
 *     subscription/billing).
 *   - staff: only the permissions explicitly granted in users.permissions.
 *
 * Permissions are action-qualified. Each feature module offers four
 * grants - read / create / edit / delete - stored as "module:action"
 * keys (e.g. "orders:create"). Granting any action on a module
 * automatically implies "module:read" (sanitized when saved).
 *
 * Legacy grants (plain module keys like "orders") still work: they
 * expand to full access on that module.
 */

export const PERMISSION_ACTIONS = ["read", "create", "edit", "delete"];

export const ACTION_LABELS = {
  read: "View",
  create: "Add",
  edit: "Edit",
  delete: "Delete",
  export: "Export",
};

/* Actions beyond the four everything has, for the modules that need them. */
const EXTRA_ACTIONS = { invoices: ["export"] };

/** Every action a module can be granted. */
export function actionsFor(moduleKey) {
  return [...PERMISSION_ACTIONS, ...(EXTRA_ACTIONS[moduleKey] || [])];
}

export const PERMISSIONS = {
  orders: {
    key: "orders",
    label: "Orders & Appointments",
    description: "View and manage customer orders, payments and order status.",
    icon: "ShoppingBag",
  },

  products: {
    key: "products",
    label: "Products & Categories",
    description:
      "Manage products, prices, images, availability and categories.",
    icon: "Palette",
  },

  customers: {
    key: "customers",
    label: "Customers",
    description:
      "View and manage customer profiles, contact details and history.",
    icon: "UserRound",
  },

  invoices: {
    key: "invoices",
    label: "Invoices",
    description: "Create, view and manage customer invoices and receipts.",
    icon: "ReceiptText",
  },

  wallet: {
    key: "wallet",
    label: "Customer Wallet",
    description:
      "View and manage customer wallet balances, credits and transactions.",
    icon: "Wallet",
  },

  membership: {
    key: "membership",
    label: "Membership",
    description:
      "Manage memberships, benefits, usage and customer membership payments.",
    icon: "Crown",
  },

  staff: {
    key: "staff",
    label: "Staff",
    description: "View and manage staff information, shifts and attendance.",
    icon: "Users",
  },

  outlets: {
    key: "outlets",
    label: "Outlets",
    description:
      "View and manage business outlets, locations and outlet settings.",
    icon: "Building2",
  },

  inventory: {
    key: "inventory",
    label: "Inventory",
    description:
      "Manage stock, quantities, availability and inventory records.",
    icon: "Boxes",
  },

  resources: {
    key: "resources",
    label: "Resources",
    description: "View business resources, customers pick one when booking.",
    icon: "Briefcase",
  },

  coupons: {
    key: "coupons",
    label: "Referral Rewards",
    description:
      "View and manage the referral program and reward payouts.",
    icon: "Gift",
  },
};

export const PERMISSION_KEYS = Object.keys(PERMISSIONS);

/* Owner-only capabilities (never grantable to staff). */
export const OWNER_ONLY_KEYS = ["staff"];

/** Default grant for a new staff member (full access to orders). */
export const DEFAULT_STAFF_PERMISSIONS = [
  "orders:read",
  "orders:create",
  "orders:edit",
  "orders:delete",
];

export const ALL_ROLES = ["owner", "manager", "staff", "super_admin"];

/**
 * Roles that may sign in to a *business* dashboard.
 *
 * Deliberately excludes "admin": platform admins authenticate through
 * their separate platform login flow.
 */
export const STAFF_LOGIN_ROLES = ["owner", "manager", "staff", "super_admin"];

/**
 * A platform admin: role "admin" with no tenant. They sit above the
 * tenant boundary rather than inside a business.
 *
 * `!user.tenantId` is the important half - an "admin" row that somehow
 * carries a tenantId is not a platform admin and must not be treated
 * as one.
 */
export function isPlatformAdmin(user) {
  return Boolean(user) && user.role === "admin" && !user.tenantId;
}

export function isActivePlatformAdmin(user) {
  return isPlatformAdmin(user) && user.isActive !== false;
}

/**
 * May this user complete a business login?
 *
 * Platform admins use their separate login flow. Business users may sign
 * in only with a recognised staff role; unknown roles and deactivated
 * accounts are refused.
 */
export function canLogin(user) {
  if (!user) return false;

  if (user.isActive === false) return false;

  return STAFF_LOGIN_ROLES.includes(user.role);
}

export function grantKey(moduleKey, action) {
  return `${moduleKey}:${action}`;
}

/** Every "module:action" key - the full-access set for owner/manager. */
export function allGrantedKeys() {
  const keys = [];

  for (const key of PERMISSION_KEYS) {
    for (const action of actionsFor(key)) {
      keys.push(grantKey(key, action));
    }
  }

  return keys;
}

/**
 * Normalize a permissions array into the canonical action-qualified list.
 *
 * Accepts either new "module:action" grants or legacy plain module keys
 * (which expand to full module access). Unknown modules, unknown actions
 * and owner-only modules are dropped; "read" is implied whenever any
 * action is granted on a module.
 */
export function sanitizePermissions(input, { includeOwnerOnly = false } = {}) {
  if (!Array.isArray(input)) return [];

  const granted = new Map();

  for (const raw of input) {
    const item = String(raw || "").trim();

    if (!item) continue;

    let moduleKey;
    let action;

    if (item.includes(":")) {
      [moduleKey, action] = item.split(":");

      if (!PERMISSION_KEYS.includes(moduleKey)) continue;

      if (!actionsFor(moduleKey).includes(action)) continue;
    } else {
      // Legacy plain module key → full module access.
      moduleKey = item;

      if (!PERMISSION_KEYS.includes(moduleKey)) continue;

      action = null;
    }

    if (!includeOwnerOnly && OWNER_ONLY_KEYS.includes(moduleKey)) continue;

    if (!granted.has(moduleKey)) granted.set(moduleKey, new Set());

    if (action) {
      granted.get(moduleKey).add(action);
    } else {
      actionsFor(moduleKey).forEach((a) => granted.get(moduleKey).add(a));
    }
  }

  const out = [];

  for (const [moduleKey, actions] of granted) {
    /* Read is implied whenever anything is granted. */
    actions.add("read");

    for (const action of actionsFor(moduleKey)) {
      if (actions.has(action)) out.push(grantKey(moduleKey, action));
    }
  }

  return out;
}

/**
 * Effective permission grants for a user/token payload.
 *
 * Owner/super_admin/manager hold full access (computed, never stored);
 * staff return their stored grants, with legacy plain keys expanded.
 */
export function getEffectivePermissions(user) {
  const role = String(user?.role || "").toLowerCase();

  if (["owner", "super_admin", "manager"].includes(role)) {
    return allGrantedKeys();
  }

  if (role === "staff") {
    return sanitizePermissions(user?.permissions);
  }

  return [];
}

/**
 * UI helper - does a *permissions array* grant `action` on `moduleKey`?
 *
 * A bare module key in the list ("orders") counts as full access, so
 * stale tokens from before the CRUD matrix keep working.
 */
export function canAccess(permissions, moduleKey, action = "read") {
  if (!Array.isArray(permissions)) return false;

  if (permissions.includes(moduleKey)) return true;

  return permissions.includes(grantKey(moduleKey, action));
}

/**
 * Token-level permission check for API routes.
 *
 * The token payload only carries `permissions` for staff (kept small);
 * managers/owners pass automatically. Returns true/false.
 */
export function tokenHasPermission(payload, moduleKey, action = "read") {
  if (!payload) return false;

  const role = String(payload.role || "").toLowerCase();

  if (["owner", "manager", "super_admin"].includes(role)) {
    return true;
  }

  if (role === "staff") {
    return canAccess(payload.permissions, moduleKey, action);
  }

  return false;
}

/**
 * Permission check against a user object (DB row or /business/me payload).
 * Owners/managers/super_admins always pass.
 */
export function hasPermission(user, moduleKey, action = "read") {
  if (!user) return false;

  const role = String(user.role || "").toLowerCase();

  if (["owner", "manager", "super_admin"].includes(role)) {
    return true;
  }

  if (role === "staff") {
    return canAccess(getEffectivePermissions(user), moduleKey, action);
  }

  return false;
}
