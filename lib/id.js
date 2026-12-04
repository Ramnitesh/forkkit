/*
 * Browser-safe UUID generator.
 *
 * Safari (and some non-secure contexts) do not expose `crypto.randomUUID`,
 * so client code must not call it directly. Prefer the native API when it
 * exists, fall back to `crypto.getRandomValues`, and finally to a
 * time/random based id.
 */
export function createId() {
  const webCrypto =
    typeof globalThis !== "undefined" && globalThis.crypto
      ? globalThis.crypto
      : typeof crypto !== "undefined"
        ? crypto
        : null;

  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID();
  }

  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    try {
      const bytes = webCrypto.getRandomValues(new Uint8Array(16));

      // Set the RFC 4122 version (4) and variant bits.
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;

      const hex = Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");

      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    } catch {
      // Fall through to the non-crypto fallback below.
    }
  }

  return [
    Date.now().toString(36),
    Math.random().toString(36).slice(2),
    Math.random().toString(36).slice(2),
  ].join("-");
}
