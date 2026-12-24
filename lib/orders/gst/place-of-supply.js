import { gstinStateCode } from "./gstin.js";
import { isStateCode } from "./state-codes.js";

/**
 * Place of supply for goods/services to a customer: the buyer's state when
 * known (GSTIN first, then a stored state), otherwise the seller's, which is
 * the right default for walk-in and B2C sales.
 */
export function resolvePlaceOfSupply({ sellerState = "", buyerGstin = "", buyerState = "" } = {}) {
  const fromGstin = gstinStateCode(buyerGstin);

  if (fromGstin) return fromGstin;
  if (isStateCode(buyerState)) return String(buyerState);

  return isStateCode(sellerState) ? String(sellerState) : "";
}

export function isIntraState(sellerState, placeOfSupply) {
  return !placeOfSupply || !sellerState || String(sellerState) === String(placeOfSupply);
}
