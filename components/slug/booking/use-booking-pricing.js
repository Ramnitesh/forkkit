"use client";

import { useEffect } from "react";
import {
  normalizePhone,
  isCustomerLinked as computeCustomerLinked,
  getMembershipBlocker,
  estimateMembershipDiscount,
} from "@/lib/bookings/booking-membership";

/* Display-only money figures; /api/booking re-computes all of them. */
export function useBookingPricing({
  config,
  stayRooms,
  stayTotal,
  serviceOnlyPrice,
  customerAuth,
  phone,
  myMembership,
  selectedService,
  setUseMembership,
  setUseWallet,
  useMembership,
  useWallet,
  wallet,
}) {
  /*
   * Non-stay resources (tables, chairs, equipment) can carry their own price.
   * The server adds that charge as its own order line, so the submitted
   * service price must stay service-only even though the guest sees the
   * combined amount here.
   */
  const extraResourceCharge = config.stay
    ? 0
    : stayRooms.reduce(
        (sum, resource) =>
          sum +
          Math.max(0, Number(resource.price || 0) || 0) * resource.quantity,
        0,
      );

  const servicePrice = config.stay
    ? stayTotal
    : serviceOnlyPrice + extraResourceCharge;

  const submittedServicePrice = config.stay ? stayTotal : serviceOnlyPrice;

  /*
   * The link only counts while the form phone still matches the linked
   * account.
   *
   * /api/booking looks the membership up by the *submitted phone*
   * (ensureCustomerRecord → applyMembershipDiscount), so a member who
   * clears or changes the phone number must not keep seeing (or opting
   * into) a discount the server would not grant. The wallet is stricter
   * still - it needs the JWT.
   */
  const linkedPhone = normalizePhone(customerAuth?.customer?.phone);

  const isCustomerLinked = computeCustomerLinked(customerAuth, phone);

  /*
   * Why the membership toggle can't be used right now, or "" when it can.
   *
   * The card always renders for a member - previously it silently vanished
   * whenever the balance ran out or no service was picked, which read as
   * "my membership disappeared". Each condition mirrors a real server
   * guard in computeScopedMembershipDiscount.
   */
  const membershipBlocker = getMembershipBlocker(
    myMembership,
    servicePrice,
    selectedService,
  );

  const membershipDiscount = estimateMembershipDiscount(
    myMembership,
    servicePrice,
    selectedService,
    membershipBlocker,
  );

  /*
   * Losing the link (phone cleared/replaced, or an unlink) must drop the
   * opt-ins too - otherwise the box stays ticked for an account the
   * server is about to bill as a different customer.
   *
   * The fetched membership/wallet stay cached so retyping the same number
   * brings the card straight back without another round trip.
   */
  useEffect(() => {
    if (isCustomerLinked) return;

    setUseMembership(false);
    setUseWallet(false);
  }, [isCustomerLinked]);

  /*
   * Same for a membership that just became ineligible (balance spent,
   * service deselected). Don't keep asking the server for a discount it
   * will refuse.
   */
  useEffect(() => {
    if (!membershipBlocker) return;

    setUseMembership(false);
  }, [membershipBlocker]);

  /*
   * Membership is opt-in (mirroring the wallet toggle): the estimate
   * only enters the totals when the member ticks the box. The server
   * re-checks eligibility (scope) authoritatively at booking.
   */
  const payableBeforeWallet = Math.max(
    0,
    servicePrice - (useMembership ? membershipDiscount : 0),
  );

  /*
   * The wallet needs the JWT (unlike the membership, which the server keys
   * by phone) and can only settle a positive payable - /api/booking runs it
   * behind `jwtCustomerId && payable > 0`.
   */
  const walletApplied =
    isCustomerLinked && useWallet && wallet && payableBeforeWallet > 0
      ? Math.min(Number(wallet.balance || 0), payableBeforeWallet)
      : 0;

  const payable = Math.max(0, payableBeforeWallet - walletApplied);

  return {
    servicePrice,
    submittedServicePrice,
    linkedPhone,
    isCustomerLinked,
    membershipBlocker,
    membershipDiscount,
    payableBeforeWallet,
    walletApplied,
    payable,
  };
}
