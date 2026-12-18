import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Cashfree's partner webhook docs describe the signature as
 * base64(HMAC-SHA256(timestamp + "." + body, partnerKey)) but their other
 * webhooks omit the dot, so accept either. A matching signature only proves
 * the call is Cashfree's; the route still re-reads status from the API.
 */
export function onboardingSignatureValid(partnerKey, timestamp, rawBody, signature) {
  if (!partnerKey || !timestamp || !signature) return false;

  const given = Buffer.from(String(signature));

  return [`${timestamp}.${rawBody}`, `${timestamp}${rawBody}`].some((message) => {
    const expected = Buffer.from(
      createHmac("sha256", partnerKey).update(message).digest("base64"),
    );

    return expected.length === given.length && timingSafeEqual(expected, given);
  });
}
