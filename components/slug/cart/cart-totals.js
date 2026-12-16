import { estimateDiscount } from "@/lib/growth/membership-scope";

/* Display-only figures; /api/checkout re-computes all of them. */
export function getCartTotals({
  items,
  tenant,
  isSalon,
  mode,
  deliveryEvaluation,
  customerAuth,
  myMembership,
  useMembership,
  usePoints,
  wallet,
  useWallet,
}) {
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryFee =
    tenant && !isSalon && mode === "delivery" ? deliveryEvaluation.fee : 0;

  const total = subtotal + deliveryFee;

  /*
   * Membership discount (display only - the server re-computes it at
   * checkout with the same rules).
   */
  const membershipEstimate = estimateDiscount(
    items,
    customerAuth ? myMembership : null,
  );

  const membershipDiscount = membershipEstimate.discount;

  /*
   * Membership is opt-in (mirroring the wallet/points toggles): the
   * discount only enters the totals when the member ticks the box.
   * The server re-checks eligibility (scope) authoritatively.
   */
  const totalAfterMembership = Math.max(
    0,
    total - (useMembership ? membershipDiscount : 0),
  );

  /*
   * Points + wallet math (display only - the server re-computes and
   * enforces everything authoritatively at checkout).
   */
  const pointsValue =
    usePoints && wallet
      ? Math.min(
          Number(wallet.points || 0) * Number(wallet.pointValue || 1),
          totalAfterMembership,
        )
      : 0;

  const walletApplied =
    useWallet && wallet
      ? Math.min(
          Number(wallet.balance || 0),
          Math.max(0, totalAfterMembership - pointsValue),
        )
      : 0;

  const payable = Math.max(
    0,
    totalAfterMembership - pointsValue - walletApplied,
  );

  const belowMin =
    tenant &&
    !isSalon &&
    mode === "delivery" &&
    subtotal < Number(tenant.minOrder || 0);

  return {
    subtotal,
    deliveryFee,
    total,
    membershipDiscount,
    membershipEstimate,
    pointsValue,
    walletApplied,
    payable,
    belowMin,
  };
}
