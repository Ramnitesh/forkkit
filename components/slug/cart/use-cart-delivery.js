"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import { toast } from "sonner";
import {
  getStoredCustomer,
  storeCustomerSession,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { newAddressId, normalizeAddresses } from "@/lib/core/addresses";
import {
  extractPincode,
  resolveDeliverySettings,
  resolveDeliveryVerificationMode,
  getTenantCoordinates,
  evaluateDelivery,
} from "@/lib/orders/delivery";

/* The delivery address: map pin, fee, eligibility and the details sheet. */
export function useCartDelivery({
  slug,
  fullDeliveryAddress,
  savedAddresses,
  setSavedAddresses,
  setCustomerAuth,
  setForm,
  setUseNewAddress,
  tenant,
  form,
  isLinked,
  isSalon,
  mode,
  storefrontModes,
  setMode,
}) {
  const [savingAddress, setSavingAddress] = useState(false);

  const [deliveryDetailsOpen, setDeliveryDetailsOpen] = useState(false);

  const [locationPickerOpen, setLocationPickerOpen] = useState(false);

  const deliveryDetailsAutoOpenedRef = useRef(false);

  /*
   * Persist the address and its pin, updating an existing entry when the line
   * matches instead of creating a duplicate.
   */
  const saveAddressToProfile = async () => {
    const stored = getStoredCustomer(slug);

    const line = fullDeliveryAddress.trim();

    if (!stored?.token) {
      toast.error("Please sign in again to save this address");
      return false;
    }

    if (!line) {
      toast.error("Enter the address first");
      return false;
    }

    if (needsPinnedDeliveryLocation && !deliveryCoords) {
      toast.error("Pin the delivery location before saving this address");
      return false;
    }

    const existingAddress = savedAddresses.find(
      (address) => address.line.trim() === line,
    );

    if (
      existingAddress &&
      (!deliveryCoords ||
        (existingAddress.latitude === deliveryCoords.latitude &&
          existingAddress.longitude === deliveryCoords.longitude))
    ) {
      toast.info("This address is already saved");
      return true;
    }

    const nextAddresses = existingAddress
      ? savedAddresses.map((address) =>
          address.id === existingAddress.id
            ? { ...address, ...deliveryCoords }
            : address,
        )
      : [
          ...savedAddresses,
          {
            id: newAddressId(),
            label: "",
            line,
            isDefault: savedAddresses.length === 0,
            ...(deliveryCoords || {}),
          },
        ];
    const next = normalizeAddresses(nextAddresses);

    setSavingAddress(true);

    try {
      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...customerAuthHeaders(slug, stored.token),
        },
        body: JSON.stringify({ addresses: next }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not save the address");

      const saved = normalizeAddresses(data.customer?.addresses);

      setSavedAddresses(saved);

      if (data.customer) {
        storeCustomerSession(slug, {
          accessToken: stored.token,
          customer: data.customer,
        });

        setCustomerAuth({ token: stored.token, customer: data.customer });
      }

      toast.success("Address saved to your account");
      return true;
    } catch (error) {
      toast.error(error.message || "Could not save the address");
      return false;
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSelectDeliveryLocation = (location) => {
    setForm((prev) => ({
      ...prev,
      // Always use the newly selected map location
      address: location.address,
      pincode: extractPincode(location.address) || "",
      googleMapsUrl: location.googleMapsUrl,
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
    }));

    setUseNewAddress(true);
    setLocationPickerOpen(false);
  };

  /*
   * Delivery radius / distance pricing. `evaluateDelivery` is the single
   * source of truth for the fee and eligibility, so the summary, the address
   * panel and the checkout guard cannot disagree.
   */
  const deliverySettings = useMemo(
    () => resolveDeliverySettings(tenant || {}),
    [tenant],
  );

  /*
   * Food businesses verify with the customer's location, retail shops with a
   * PIN code. The business can override this in Settings -> Delivery details;
   * "auto" follows its industry.
   */
  const deliveryVerificationMode = useMemo(
    () => resolveDeliveryVerificationMode(tenant || {}, deliverySettings),
    [tenant, deliverySettings],
  );

  const deliveryCoords = useMemo(
    () =>
      form.latitude != null && form.longitude != null
        ? { latitude: form.latitude, longitude: form.longitude }
        : null,
    [form.latitude, form.longitude],
  );

  const deliveryLocationRequired =
    Boolean(getTenantCoordinates(tenant)) &&
    (deliverySettings.radiusKm > 0 ||
      deliverySettings.freeRadiusKm > 0 ||
      deliverySettings.perKmFee > 0);

  const needsPinnedDeliveryLocation =
    deliveryVerificationMode === "geo" || deliveryLocationRequired;

  const matchingSavedAddress = savedAddresses.find(
    (address) => address.line.trim() === fullDeliveryAddress.trim(),
  );

  const shouldSaveDeliveryAddress = Boolean(
    isLinked &&
    Boolean(fullDeliveryAddress.trim()) &&
    (!needsPinnedDeliveryLocation || deliveryCoords) &&
    (!matchingSavedAddress ||
      (deliveryCoords &&
        (matchingSavedAddress.latitude !== deliveryCoords.latitude ||
          matchingSavedAddress.longitude !== deliveryCoords.longitude))),
  );

  /*
   * Retail verification uses the dedicated field, so a blank field cannot be
   * satisfied by digits elsewhere. Food orders use the PIN found in the
   * geocoded address, when the business has also configured a PIN whitelist.
   */
  const deliveryPincode =
    deliveryVerificationMode === "pincode"
      ? form.pincode
      : extractPincode(form.address) || "";

  const deliveryEvaluation = useMemo(
    () =>
      evaluateDelivery({
        tenant: tenant || {},
        address: fullDeliveryAddress,
        coords: deliveryCoords,
        pincode: deliveryPincode,
        settings: deliverySettings,
      }),
    [
      tenant,
      fullDeliveryAddress,
      deliveryCoords,
      deliveryPincode,
      deliverySettings,
    ],
  );

  const displayDeliveryAddress =
    typeof deliveryEvaluation.distanceKm === "number" &&
    fullDeliveryAddress.trim()
      ? `${fullDeliveryAddress} (${deliveryEvaluation.distanceKm} km away)`
      : fullDeliveryAddress;

  /*
   * A saved/default address often already ends in a PIN code. Seed the
   * dedicated field once so a retail customer is not asked to type the same
   * digits twice. Clearing the field afterwards is respected.
   */
  useEffect(() => {
    if (deliveryVerificationMode !== "pincode") return;

    const extracted = extractPincode(form.address);

    if (!extracted) return;

    setForm((prev) => (prev.pincode ? prev : { ...prev, pincode: extracted }));
    /* Deliberately keyed on the address: clearing the field is respected. */
  }, [deliveryVerificationMode, form.address]);

  /*
   * "Switch to pickup" is the tenant's chosen handling for out-of-range
   * delivery addresses. Only auto-switch when pickup is actually offered;
   * otherwise the place-order guard below blocks the delivery.
   */
  useEffect(() => {
    if (isSalon || mode !== "delivery") return;

    if (deliveryEvaluation.action !== "pickup") return;

    if (!storefrontModes.includes("pickup")) return;

    setMode("pickup");

    toast.info(
      "This address is outside our delivery area, so we switched you to pickup.",
    );
  }, [isSalon, mode, deliveryEvaluation.action, storefrontModes]);

  /*
   * Selecting delivery opens the delivery details sheet once for a signed-in
   * shopper with addresses on file. Saving a new address must not reopen it.
   */
  useEffect(() => {
    if (mode !== "delivery") {
      deliveryDetailsAutoOpenedRef.current = false;
      return;
    }

    if (
      isLinked &&
      savedAddresses.length > 0 &&
      !deliveryDetailsAutoOpenedRef.current
    ) {
      deliveryDetailsAutoOpenedRef.current = true;
      setDeliveryDetailsOpen(true);
    }
  }, [mode, isLinked, savedAddresses.length]);

  const selectSavedAddress = (address) => {
    const hasPinnedCoordinates =
      Number.isFinite(Number(address.latitude)) &&
      Number.isFinite(Number(address.longitude)) &&
      address.latitude !== null &&
      address.latitude !== undefined &&
      address.longitude !== null &&
      address.longitude !== undefined;

    setForm((prev) => ({
      ...prev,
      address: address.line,
      addressDetails: "",
      pincode: extractPincode(address.line) || "",
      googleMapsUrl: hasPinnedCoordinates
        ? `https://www.google.com/maps?q=${address.latitude},${address.longitude}`
        : "",
      latitude: hasPinnedCoordinates ? Number(address.latitude) : null,
      longitude: hasPinnedCoordinates ? Number(address.longitude) : null,
    }));
    setUseNewAddress(false);
  };

  const enterNewAddress = () => {
    setUseNewAddress(true);
    setLocationPickerOpen(true);
  };

  const handleDeliveryDetailsDone = async () => {
    if (!fullDeliveryAddress.trim()) {
      toast.error("Add a delivery address or choose a saved address");
      return;
    }

    if (needsPinnedDeliveryLocation && !deliveryCoords) {
      setLocationPickerOpen(true);
      return;
    }

    if (isLinked && shouldSaveDeliveryAddress) {
      const saved = await saveAddressToProfile();

      if (!saved) return;
    }

    setDeliveryDetailsOpen(false);
  };

  return {
    savingAddress,
    deliveryDetailsOpen,
    setDeliveryDetailsOpen,
    locationPickerOpen,
    setLocationPickerOpen,
    handleSelectDeliveryLocation,
    deliverySettings,
    deliveryVerificationMode,
    deliveryCoords,
    deliveryLocationRequired,
    needsPinnedDeliveryLocation,
    shouldSaveDeliveryAddress,
    deliveryPincode,
    deliveryEvaluation,
    displayDeliveryAddress,
    selectSavedAddress,
    enterNewAddress,
    handleDeliveryDetailsDone,
  };
}
