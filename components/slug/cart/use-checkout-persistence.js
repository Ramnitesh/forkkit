"use client";

import { useRef, useState, useEffect } from "react";
import { readCartCheckout, writeCartCheckout } from "@/lib/orders/cart-checkout";

export function useCheckoutPersistence({
  slug,
  setMode,
  setForm,
  setUseWallet,
  setUsePoints,
  setUseMembership,
  setUseNewAddress,
  setNameAsked,
  mode,
  form,
  useWallet,
  usePoints,
  useMembership,
  useNewAddress,
  nameAsked,
}) {
  /*
   * Checkout form persistence.
   *
   * Everything the shopper types here (mode, table number, address,
   * instructions, schedule, wallet/points choices) is saved per store and
   * restored once the page mounts. It is removed after the order is created.
   * Restore runs before the account prefill below, so a signed-in shopper's
   * verified name/phone still win while their own delivery address is kept.
   */
  const restoredCheckoutForRef = useRef(null);

  const [checkoutRestored, setCheckoutRestored] = useState(false);

  const checkoutClearedRef = useRef(false);

  useEffect(() => {
    if (!slug || restoredCheckoutForRef.current === slug) return;

    const stored = readCartCheckout(slug);

    if (stored) {
      if (typeof stored.mode === "string" && stored.mode) {
        setMode(stored.mode);
      }

      if (
        stored.form &&
        typeof stored.form === "object" &&
        !Array.isArray(stored.form)
      ) {
        setForm((prev) => ({ ...prev, ...stored.form }));
      }

      if (typeof stored.useWallet === "boolean") {
        setUseWallet(stored.useWallet);
      }
      if (typeof stored.usePoints === "boolean") {
        setUsePoints(stored.usePoints);
      }
      if (typeof stored.useMembership === "boolean") {
        setUseMembership(stored.useMembership);
      }
      if (typeof stored.useNewAddress === "boolean") {
        setUseNewAddress(stored.useNewAddress);
      }
      if (typeof stored.nameAsked === "boolean") {
        setNameAsked(stored.nameAsked);
      }
    }

    restoredCheckoutForRef.current = slug;
    setCheckoutRestored(true);
  }, [slug]);

  useEffect(() => {
    if (!slug || !checkoutRestored || checkoutClearedRef.current) return;

    writeCartCheckout(slug, {
      mode,
      form,
      useWallet,
      usePoints,
      useMembership,
      useNewAddress,
      nameAsked,
    });
  }, [
    slug,
    checkoutRestored,
    mode,
    form,
    useWallet,
    usePoints,
    useMembership,
    useNewAddress,
    nameAsked,
  ]);

  return { checkoutClearedRef };
}
