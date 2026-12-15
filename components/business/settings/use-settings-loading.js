"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { resolveDeliverySettings } from "@/lib/orders/delivery";
import { resolveSettingsSection } from "@/lib/business/settings-sections.mjs";

/* Loads the business and user, and keeps the open tab in the URL. */
export function useSettingsLoading({
  initialTabRef,
  setT,
  setSavedTenant,
  setSavedSlug,
  setSlugLocked,
  setUser,
  setSavedUser,
  setActiveTab,
  savedTenant,
  setDeliveryPincodeDraft,
  phoneOtpSent,
  phoneOtpSeconds,
  setPhoneOtpSeconds,
  t,
  activeTab,
}) {
  /* Capture the requested tab before the URL-sync effect can rewrite it. */
  useEffect(() => {
    if (typeof window === "undefined") return;

    initialTabRef.current = new URLSearchParams(window.location.search).get(
      "tab",
    );
  }, []);

  // =========================================================
  // LOAD BUSINESS + USER
  // =========================================================

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        if (!token) {
          toast.error("Please login again");
          return;
        }

        const res = await fetch("/api/business/me", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.error || "Failed to load settings");
        }

        setT(data.tenant || null);
        setSavedTenant(data.tenant || null);
        setSavedSlug(data.tenant?.slug || "");
        /* Saved links start read-only (Edit button); only open the editor
         * when the business does not have a storefront slug yet. */
        setSlugLocked(Boolean(data.tenant?.slug));
        setUser(data.user || null);
        setSavedUser(data.user || null);

        /*
         * Only the owner manages tenant-wide settings. Every other role
         * (manager, staff) lands on the profile section, which is all they
         * may edit here.
         */
        const canManage = ["owner", "super_admin"].includes(
          String(data.user?.role || "").toLowerCase(),
        );

        setActiveTab(
          resolveSettingsSection(initialTabRef.current, canManage),
        );
      } catch (error) {
        console.error("Load settings error:", error);

        toast.error(error.message || "Failed to load settings");
      }
    };

    loadSettings();
  }, []);

  /* Seed the editable PIN-code text when the saved tenant (re)loads. */
  useEffect(() => {
    if (!savedTenant?.id) return;

    setDeliveryPincodeDraft(
      resolveDeliverySettings(savedTenant).servicePincodes.join(", "),
    );
  }, [savedTenant]);

  useEffect(() => {
    if (!phoneOtpSent || phoneOtpSeconds <= 0) return undefined;

    const timer = setTimeout(() => {
      setPhoneOtpSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [phoneOtpSent, phoneOtpSeconds]);

  /* Keep the open section in the URL so a refresh reopens it. */
  useEffect(() => {
    if (!t || typeof window === "undefined") return;

    const url = new URL(window.location.href);

    if ((url.searchParams.get("tab") || "") !== activeTab) {
      if (activeTab) url.searchParams.set("tab", activeTab);
      else url.searchParams.delete("tab");

      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [t, activeTab]);

  /* The browser's Back button returns a phone to the list of sections. */
  useEffect(() => {
    const onPopState = () => {
      const requested = new URLSearchParams(window.location.search).get("tab");

      setActiveTab(requested || "");
    };

    window.addEventListener("popstate", onPopState);

    return () => window.removeEventListener("popstate", onPopState);
  }, []);
}
