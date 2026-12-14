"use client";

import { useState, useCallback, useEffect } from "react";
import { toast } from "sonner";
import {
  getStoredCustomer,
  tokenKey,
  customerKey,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";

/* The signed-in customer: wallet, membership, unlinking. */
export function useBookingCustomer({ slug, setPhone, setName, signOut, setNameAsked }) {
  /*
   * Logged-in customer (optional) - enables the wallet payment option
   * and the membership discount line in the booking summary.
   *
   * The link is only honoured while the form phone still matches the
   * linked account, because /api/booking resolves the membership by the
   * *submitted phone* (ensureCustomerRecord) - only the wallet needs the
   * JWT. See `isCustomerLinked` below.
   */
  const [customerAuth, setCustomerAuth] = useState(null);

  const [wallet, setWallet] = useState(null);

  const [useWallet, setUseWallet] = useState(false);

  const [useMembership, setUseMembership] = useState(false);

  const [myMembership, setMyMembership] = useState(null);

  /*
   * The wallet + membership fetches settle after first paint. Rendering
   * before they land makes the summary flash in and out, so hold it back
   * until we know whether there is anything to show.
   */
  const [customerAuthResolved, setCustomerAuthResolved] = useState(false);

  /*
   * Wallet balance and active membership for the summary below. Display only -
   * /api/booking re-computes and enforces the scope-aware discount and the
   * wallet debit cap authoritatively.
   *
   * Both calls are needed before the summary can be drawn, so they settle
   * together, and one failure must not hide the other - the wallet and the
   * membership are independent features.
   *
   * Takes the token rather than reading the session, because a guest who
   * verifies their number at the submit button has one by the time they are
   * halfway through this booking, and their benefits belong in the total they
   * are about to confirm rather than in their next visit.
   *
   * `isStale` lets the mount effect drop a response that arrives after the
   * slug has changed. Called with no guard - from the submit button - it has
   * nothing to be stale against.
   */
  const loadCustomerExtras = useCallback(
    async (token, isStale) => {
      if (!token) {
        setCustomerAuthResolved(true);

        return;
      }

      const [walletResult, membershipResult] = await Promise.allSettled([
        fetch("/api/customer/wallet", {
          headers: customerAuthHeaders(slug, token),
        }).then((r) => (r.ok ? r.json() : null)),

        fetch(`/api/tenant/${encodeURIComponent(slug)}/membership`, {
          headers: customerAuthHeaders(slug, token),
        }).then((r) => (r.ok ? r.json() : null)),
      ]);

      for (const [label, result] of [
        ["wallet", walletResult],
        ["membership", membershipResult],
      ]) {
        if (result.status === "rejected") {
          console.error(
            `Booking page: ${label} request failed:`,
            result.reason,
          );
        }
      }

      if (isStale?.()) return;

      if (walletResult.status === "fulfilled") {
        const walletData = walletResult.value?.wallet || null;

        setWallet(walletData);

        /*
         * A redeemer customer's signup bonus is applied to this booking by the
         * server whether or not they tick anything. Pre-ticking the toggle is
         * not what makes that happen - it only means the reduction appears in
         * the total they are about to confirm, with a reason, instead of
         * arriving later as an unexplained debit. Unticking sends
         * couponBonusOptOut, which is how they keep it for next time.
         */
        if (Number(walletData?.couponBonus?.amount || 0) > 0) {
          setUseWallet(true);
        }
      }

      if (membershipResult.status === "fulfilled") {
        setMyMembership(membershipResult.value?.myMembership || null);
      }

      setCustomerAuthResolved(true);
    },
    [slug],
  );

  /*
   * Logged-in customer? Resolve the session so the summary can offer wallet
   * payment and show the plan discount.
   *
   * This effect can both set AND clear: a missing link must wipe the
   * cached wallet/membership, otherwise the summary keeps rendering a
   * previous customer's benefits after they unlink.
   */
  useEffect(() => {
    if (!slug) {
      setCustomerAuthResolved(true);

      return;
    }

    let cancelled = false;

    const stored = getStoredCustomer(slug);

    if (!stored?.customer) {
      setCustomerAuth(null);
      setWallet(null);
      setMyMembership(null);
      setCustomerAuthResolved(true);

      return;
    }

    setCustomerAuth(stored);

    /*
     * The session fills in the identity the fields are hidden behind.
     *
     * Without this the phone field stays blank for a signed-in customer, and
     * then two things break at once: `validateForm` refuses the booking for a
     * missing phone, and `isCustomerLinked` compares an empty string against
     * the linked number, so the membership opt-in is silently dropped and the
     * member pays more than they should.
     */
    if (stored.customer.phone) {
      setPhone(stored.customer.phone);
    }

    if (stored.customer.name) {
      setName(stored.customer.name);
    }

    loadCustomerExtras(stored.token, () => cancelled).catch((error) => {
      console.error("Booking page: customer extras error:", error);

      if (!cancelled) {
        setCustomerAuthResolved(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [slug, loadCustomerExtras]);

  /*
   * The account page (or another tab) can clear the stored link while
   * this page is open. Without this the summary would keep showing a
   * logged-out customer's membership and wallet.
   */
  useEffect(() => {
    if (!slug) return;

    function onStorage(event) {
      /*
       * Compared against the shared key builders rather than the literals, so
       * the two cannot drift. These keys are the contract between the login
       * screen, the cart, this form and every other surface of the store.
       */
      if (
        event.key &&
        event.key !== tokenKey(slug) &&
        event.key !== customerKey(slug)
      ) {
        return;
      }

      const stored = getStoredCustomer(slug);

      if (stored?.customer) return;

      setCustomerAuth(null);
      setWallet(null);
      setMyMembership(null);
    }

    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, [slug]);

  /*
   * Drop the stored customer link for this tenant.
   *
   * Goes through the shared session rather than deleting the keys directly, so
   * the avatar in the corner empties on the same render and other open tabs
   * pick it up via the `storage` event. The opt-ins are cleared too -
   * otherwise the discount box would stay ticked with nothing behind it.
   */
  function unlinkCustomer() {
    if (!slug) return;

    signOut();

    setCustomerAuth(null);
    setWallet(null);
    setMyMembership(null);
    setUseMembership(false);
    setUseWallet(false);

    /*
     * The identity goes with the link.
     *
     * Both fields were filled from the session rather than typed, so leaving
     * them would put a verified number back in front of someone who has just
     * asked to be unlinked, still marked as theirs. The point of unlinking is
     * to book as a guest, which means the guest flow starts empty.
     */
    setPhone("");
    setName("");
    setNameAsked(false);

    toast.success("Customer account unlinked");
  }

  return {
    customerAuth,
    setCustomerAuth,
    wallet,
    useWallet,
    setUseWallet,
    useMembership,
    setUseMembership,
    myMembership,
    customerAuthResolved,
    loadCustomerExtras,
    unlinkCustomer,
  };
}
