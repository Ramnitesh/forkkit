"use client";

import { useMemo } from "react";
import { canAccess } from "@/lib/auth/permissions";
import { resolveOrderStatusSettings } from "@/lib/orders/order-status-config";

/* What this user may change. */
export function usePermissions({ teamsEnabled, me, tenantInfo, staffList }) {
  /*
   * Only owners / managers / super admins can assign staff, and only while
   * the Teams & Staff feature is active. With the feature off there is no
   * roster to assign to and the server leaves record visibility unscoped.
   */
  const canAssignStaff =
    teamsEnabled && ["owner", "manager", "super_admin"].includes(me?.role);

  const canCreateOrders =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "orders", "create");

  const canEditResources =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "resources", "edit");

  /*
   * The tenant's resolved status workflows (lib/orders/order-status-config.js):
   * per-business-type steps, renamed / hidden / reordered from Settings.
   * Undefined until the first list load resolves, but every consumer
   * guards on it and falls back to canonical labels, so the first paint
   * is never blocked on it.
   */
  const statusConfig = useMemo(
    () => resolveOrderStatusSettings(tenantInfo),
    [tenantInfo],
  );

  const staffNameById = (staffId) => {
    if (!staffId) return null;

    const member = staffList.find((candidate) => candidate.id === staffId);

    if (member) return member.name;

    /*
     * The owner is a legitimate assignee - the DEFAULT while the team has
     * no staff (see lib/bookings/assign-staff.js) - but /api/business/staff lists
     * only `staff` and `manager`, so the owner is never in `staffList`.
     * Without this fallback every owner-assigned record rendered as
     * "Unassigned" while actually holding someone.
     */
    if (me?.id === staffId) return me?.name || "Owner";

    return null;
  };

  return {
    canAssignStaff,
    canCreateOrders,
    canEditResources,
    statusConfig,
    staffNameById,
  };
}
