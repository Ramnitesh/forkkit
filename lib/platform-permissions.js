/**
 * Platform admin permission catalog.
 *
 * Platform users are `users` rows with role='admin' and no tenantId.
 * - `platform_super_admin` (or legacy admin with no permissions set) => full access.
 * - Otherwise access is the explicit list of keys below.
 *
 * Keys are stored in `users.platformPermissions` (jsonb array).
 */

export const PLATFORM_PERMISSIONS = {
  dashboard: { key: "dashboard", label: "Dashboard", description: "View platform dashboard." },
  stores: { key: "stores", label: "Stores", description: "View and manage stores/businesses." },
  users: { key: "users", label: "Users", description: "View and manage users." },
  team: { key: "team", label: "Team & Access", description: "Manage platform team members and access." },
  followups: { key: "followups", label: "Follow-ups", description: "View follow-up queue and add discussion notes." },
  features: { key: "features", label: "Features", description: "Manage feature catalog and tenant features." },
  feature_requests: { key: "feature_requests", label: "Feature Payments", description: "Review feature payment requests." },
  partners: { key: "partners", label: "Partners", description: "Manage partners, commissions and payouts." },
  coupons: { key: "coupons", label: "Coupon Codes", description: "Manage coupon codes." },
  audit: { key: "audit", label: "Activity Log", description: "View platform audit log." },
  analytics: { key: "analytics", label: "Analytics", description: "View platform analytics." },
  bulk_data: { key: "bulk_data", label: "Bulk Data", description: "Use bulk data tools." },
  whatsapp: { key: "whatsapp", label: "WhatsApp", description: "Send WhatsApp messages." },
  profile: { key: "profile", label: "My Profile", description: "View own profile." },
};

export const PLATFORM_PERMISSION_KEYS = Object.keys(PLATFORM_PERMISSIONS);
export const PLATFORM_SUPER_ADMIN = "platform_super_admin";
export const ALL_PLATFORM_PERMISSIONS = [PLATFORM_SUPER_ADMIN, ...PLATFORM_PERMISSION_KEYS];

export function normalizePlatformPermissions(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const raw of input) {
    const key = String(raw || "").trim();
    if (!key) continue;
    if (key === PLATFORM_SUPER_ADMIN) {
      if (!out.includes(PLATFORM_SUPER_ADMIN)) out.push(PLATFORM_SUPER_ADMIN);
      continue;
    }
    if (PLATFORM_PERMISSION_KEYS.includes(key) && !out.includes(key)) out.push(key);
  }
  // super admin implies everything; keep it explicit
  if (out.includes(PLATFORM_SUPER_ADMIN)) return [PLATFORM_SUPER_ADMIN];
  return out;
}

export function isPlatformSuperAdmin(user) {
  if (!user || user.role !== "admin" || user.tenantId) return false;
  const perms = Array.isArray(user.platformPermissions) ? user.platformPermissions : null;
  // Legacy admins (no permissions column set / null) keep full access.
  if (perms === null) return true;
  if (perms.includes(PLATFORM_SUPER_ADMIN)) return true;
  // Empty array on an existing admin row would lock them out; treat as super admin.
  if (perms.length === 0) return true;
  return false;
}

export function hasPlatformPermission(user, permission) {
  if (!user || user.role !== "admin" || user.tenantId) return false;
  if (!permission) return true;
  if (isPlatformSuperAdmin(user)) return true;
  const perms = Array.isArray(user.platformPermissions) ? user.platformPermissions : [];
  return perms.includes(permission);
}

export function getEffectivePlatformPermissions(user) {
  if (isPlatformSuperAdmin(user)) return [PLATFORM_SUPER_ADMIN, ...PLATFORM_PERMISSION_KEYS];
  const perms = Array.isArray(user?.platformPermissions) ? user.platformPermissions : [];
  return normalizePlatformPermissions(perms);
}
