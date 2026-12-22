/* Whether a membership request asks to pay from the customer wallet (one payment or per contributor). */
export function asksForWalletPayment(body) {
  if (body?.paymentType === "wallet") return true;
  return Array.isArray(body?.contributions) && body.contributions.some((c) => c?.paymentType === "wallet");
}
