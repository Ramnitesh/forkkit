"use client";

import { useState, useCallback, useEffect } from "react";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { normalizeAddresses, getDefaultAddress } from "@/lib/core/addresses";

/* The signed-in customer: saved addresses, wallet and membership. */
export function useCartCustomer({ setUseWallet, slug, setForm }) {
  /*
   * Logged-in customer (if any) - prefills the contact form and links
   * the order to their account for history / wallet / loyalty.
   */
  const [customerAuth, setCustomerAuth] = useState(null);

  /*
   * The customer's saved addresses, kept in sync with the profile. The default
   * one prefills the delivery address; the rest are offered as one-tap picks so
   * a returning shopper never re-types an address they already saved.
   */
  const [savedAddresses, setSavedAddresses] = useState([]);

  /*
   * Wallet + loyalty options at checkout (wallet module plans only).
   */
  const [wallet, setWallet] = useState(null);

  /*
   * Active membership (display estimate only - the server re-computes
   * the scope-aware amount and its eligible items at checkout).
   */
  const [myMembership, setMyMembership] = useState(null);

  /*
   * Wallet, points and membership - the checkout toggles only a session can
   * show.
   *
   * Split out of the prefill effect below because a guest who verifies their
   * number at the submit button gets a session without a page load. Without
   * this, their wallet balance and membership discount would first appear on
   * their *next* visit, on an order they are placing right now.
   */
  /*
   * Returns a promise, so the submit path can *wait* for the figures to land
   * before sending the request that uses them. Without the await, a guest who
   * verified their number at the submit button would place the order (and pay
   * for it on a fresh wallet debit) a few hundred milliseconds before the
   * balance their toggles depend on had arrived - the very "next-visit" bug
   * this was split out to prevent.
   */
  const loadCustomerExtras = useCallback(
    (token) => {
      if (!token) return Promise.resolve();

      /*
       * Load wallet/points summary for checkout options.
       */
      const walletPromise = fetch("/api/customer/wallet", {
        headers: customerAuthHeaders(slug, token),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.wallet) return;

          setWallet(data.wallet);

          /*
           * A redeemer customer's signup bonus is applied to this order by the
           * server whether or not they tick anything. Pre-ticking the toggle
           * here is not what makes that happen - it only means the reduction
           * shows up in the total they are about to confirm, with a reason,
           * instead of arriving as an unexplained debit later.
           *
           * Unticking it sends couponBonusOptOut, which is the only way to
           * keep the bonus in the wallet for next time.
           */
          if (Number(data.wallet.couponBonus?.amount || 0) > 0) {
            setUseWallet(true);
          }
        })
        .catch(() => {});

      /*
       * Load the active membership for the display-only discount line.
       */
      const membershipPromise = fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        {
          headers: customerAuthHeaders(slug, token),
        },
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.myMembership) setMyMembership(data.myMembership);
        })
        .catch(() => {});

      return Promise.all([walletPromise, membershipPromise]);
    },
    [slug],
  );

  /*
   * Prefill the form from the logged-in customer's saved profile.
   */
  useEffect(() => {
    if (!slug) return;

    const stored = getStoredCustomer(slug);

    if (!stored?.customer) return;

    setCustomerAuth(stored);

    const storedAddresses = normalizeAddresses(stored.customer.addresses);

    setSavedAddresses(storedAddresses);

    const defaultAddress = getDefaultAddress(storedAddresses);

    /*
     * The session wins over anything restored from a previous cart, and not
     * the other way round.
     *
     * It used to be `prev.phone || stored.customer.phone`, which left a stale
     * restored number in place while the request carried a token for a
     * different one. The order would then be filed under a phone the account
     * has never heard of, and /api/checkout rejects it as phone_mismatch -
     * the customer is signed in and still cannot order, for a reason that
     * looks like an application bug.
     *
     * Address still prefers the restored value: it is not part of identity,
     * and a half-filled delivery address is worth keeping. Failing that, the
     * account's default address is used.
     */
    setForm((prev) => {
      const useDefaultAddress = !prev.address && defaultAddress;
      const latitude = useDefaultAddress
        ? (defaultAddress.latitude ?? null)
        : prev.latitude;
      const longitude = useDefaultAddress
        ? (defaultAddress.longitude ?? null)
        : prev.longitude;

      return {
        ...prev,
        name: stored.customer.name || prev.name || "",
        phone: stored.customer.phone || prev.phone || "",
        address: prev.address || defaultAddress?.line || "",
        ...(useDefaultAddress
          ? {
              latitude,
              longitude,
              googleMapsUrl:
                latitude != null && longitude != null
                  ? `https://www.google.com/maps?q=${latitude},${longitude}`
                  : "",
            }
          : {}),
      };
    });

    loadCustomerExtras(stored.token);
  }, [slug, loadCustomerExtras]);

  return {
    customerAuth,
    setCustomerAuth,
    savedAddresses,
    setSavedAddresses,
    wallet,
    myMembership,
    loadCustomerExtras,
  };
}
