"use client";

import { useEffect } from "react";

/* Loading the current user and staff list. */
export function useCreateData({
  setMe,
  setTeamsEnabled,
  setResourcesEnabled,
  setStaffList,
}) {
  // Load current user (role gate) + active staff list for assignment.
  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    const loadStaffContext = async () => {
      try {
        const [meRes, staffRes] = await Promise.all([
          fetch("/api/business/me", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch("/api/business/staff", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        const meData = await meRes.json();

        if (meRes.ok && meData.user) {
          setMe(meData.user);

          const modules = Array.isArray(meData.tenant?.enabledModules)
            ? meData.tenant.enabledModules
            : Array.isArray(meData.business?.enabledModules)
              ? meData.business.enabledModules
              : [];

          setTeamsEnabled(modules.includes("teams"));
          setResourcesEnabled(modules.includes("bookings"));
        }

        const staffData = await staffRes.json();

        if (staffRes.ok) {
          setStaffList(
            Array.isArray(staffData.staff)
              ? staffData.staff.map((member) => ({
                  id: member.id,
                  name: member.name,
                }))
              : [],
          );
        }
      } catch (error) {
        console.error("Staff context loading error:", error);
      }
    };

    loadStaffContext();
  }, []);
}
