"use client";

import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  resolveDeliverySettings,
  resolveDeliveryVerificationMode,
  getTenantCoordinates,
  normalizeTenantLocation,
} from "@/lib/orders/delivery";
import { getCurrentLocation, getLocationErrorMessage } from "@/lib/utils";
import { normalizeBusinessHours, resolveStayTimes } from "@/lib/business/business-hours";
import { normalizePhone } from "@/lib/core/phone";

/* Delivery settings, the store's map pin and opening hours. */
export function useStoreLocation({ t, setBusinessField, setT, setLocatingStore }) {
  /*
   * Delivery area & distance pricing. Resolved through the shared helper so
   * the settings form, the cart and the checkout API all read the same shape.
   */
  const deliverySettings = resolveDeliverySettings(t || {});

  const resolvedVerificationMode = resolveDeliveryVerificationMode(
    t || {},
    deliverySettings,
  );

  const setDeliverySettings = (patch) =>
    setBusinessField("deliverySettings", {
      ...deliverySettings,
      ...patch,
    });

  const storeCoordinates = getTenantCoordinates(t || {});

  const storeLocationAddress = String(t?.location?.address || t?.address || "");

  const [storeLocationPickerOpen, setStoreLocationPickerOpen] = useState(false);

  const [addressLocationPickerOpen, setAddressLocationPickerOpen] =
    useState(false);

  const [storeSelectedLocation, setStoreSelectedLocation] = useState(null);

  /*
   * The business address and the store pinpoint describe the same place.
   * Keep the human-readable address on both so the Business details and Orders sections
   * never disagree; coordinates are only added when the owner captures a
   * location or picks one on the map.
   */
  const setStoreAddress = (address) => {
    const nextAddress = String(address ?? "");

    setT((prev) => ({
      ...(prev || {}),
      address: nextAddress,
      ...(prev?.location
        ? { location: { ...prev.location, address: nextAddress } }
        : {}),
    }));
  };

  const setStoreCoordinates = (coords, address) => {
    const nextAddress = String(address || "").trim().slice(0, 150);

    setT((prev) => {
      const syncedAddress = nextAddress || String(prev?.address || "");

      return {
        ...(prev || {}),
        ...(nextAddress ? { address: nextAddress } : {}),
        location: normalizeTenantLocation(
          { ...coords, address: syncedAddress },
          syncedAddress,
        ),
      };
    });
  };

  const captureStoreLocation = async () => {
    try {
      setLocatingStore(true);

      const location = await getCurrentLocation();

      if (location) {
        setStoreCoordinates(location, location.address);
        toast.success(
          location.address
            ? "Address filled from your current location"
            : "Store location captured",
        );
      }
    } catch (error) {
      console.error("Failed to capture store location:", error);
      const msg = getLocationErrorMessage(error);
      toast.error("Couldn’t capture store location", {
        description: msg,
        duration: 8000,
      });
    } finally {
      setLocatingStore(false);
    }
  };

  /*
   * Per-day business hours normalized for display. Legacy flat
   * `businessHours` data is seeded into every weekday automatically.
   */
  const normalizedHours = useMemo(
    () => normalizeBusinessHours(t?.businessHours),
    [t?.businessHours],
  );

  const stayTimes = useMemo(
    () => resolveStayTimes(t?.businessHours),
    [t?.businessHours],
  );

  /*
   * Legacy tenants store 10-digit numbers while PhoneInput emits E.164, so
   * compare canonical values when linking the two contact fields.
   */
  const samePhoneAndWhatsapp =
    Boolean(t?.whatsappNumber) &&
    normalizePhone(t.phone) === normalizePhone(t.whatsappNumber);

  return {
    deliverySettings,
    resolvedVerificationMode,
    setDeliverySettings,
    storeCoordinates,
    storeLocationAddress,
    storeLocationPickerOpen,
    setStoreLocationPickerOpen,
    addressLocationPickerOpen,
    setAddressLocationPickerOpen,
    setStoreSelectedLocation,
    setStoreAddress,
    setStoreCoordinates,
    captureStoreLocation,
    normalizedHours,
    stayTimes,
    samePhoneAndWhatsapp,
  };
}
