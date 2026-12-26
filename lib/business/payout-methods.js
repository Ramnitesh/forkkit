/** How a commission or incentive payout can be handed over. It is written at the front of the payout's note. */
export const PAYOUT_METHODS = ["Cash", "UPI", "Bank transfer", "Cheque", "Other"];

/** A payout's note split into how it was paid and what the owner wrote: "UPI · December" -> { method: "UPI", text: "December" }. */
export function payoutParts(note) {
  const [first, ...rest] = String(note || "").split(" · ");
  const method = PAYOUT_METHODS.find((entry) => entry === first) || "";

  return method ? { method, text: rest.join(" · ") } : { method: "", text: String(note || "") };
}
