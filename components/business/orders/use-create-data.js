"use client";

import { useEffect } from "react";
import { hasPermission } from "@/lib/auth/permissions";

/* Loading the catalog and staff the create form needs. */
export function useCreateData({
  me,
  setCatalogProducts,
  setCatalogCategories,
  setMe,
  setTeamsEnabled,
  setResourcesEnabled,
  setStaffList,
}) {
  // Load the tenant's catalog once for the searchable item picker.
  useEffect(() => {
    /*
     * Staff who only have orders access still need this page - they are
     * assigned records and must be able to read them. The item picker is a
     * products feature, though, and fetching it without `products:read`
     * only produces a 403 in the console. Wait for the effective user, and
     * skip the catalog entirely when the permission is not granted.
     */
    if (!me) return;

    if (!hasPermission(me, "products", "read")) {
      setCatalogProducts([]);
      setCatalogCategories([]);
      return;
    }

    let cancelled = false;

    const loadCatalog = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch("/api/business/products", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Unable to load catalog");
        }

        if (cancelled) return;

        setCatalogProducts(data.products || []);
        setCatalogCategories(data.categories || []);
      } catch (error) {
        if (!cancelled) console.error("Catalog loading error:", error);
      }
    };

    loadCatalog();

    return () => {
      cancelled = true;
    };
  }, [me]);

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
