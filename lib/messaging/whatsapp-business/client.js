/*
 * The hexatech-platform WhatsApp client for per-business numbers.
 *
 * Server-only: it carries HEXATECH_PLATFORM_API_KEY. Never import it from a
 * client component. Every method resolves to { ok, data } or
 * { ok: false, code, retryable, status, error } and never throws.
 *
 * This is separate from whatsapp-messaging.js, which sends from Hexatech's own
 * number for the platform admin.
 */
import { createWhatsAppClient } from "@hexatech-dev/shared/whatsapp";

const clients = new Map();

export function isBusinessWhatsappConfigured() {
  return Boolean(
    process.env.HEXATECH_PLATFORM_URL && process.env.HEXATECH_PLATFORM_API_KEY,
  );
}

/** One shared client per timeout; omit it for the client's 15 s default. */
export function getBusinessWhatsappClient(timeoutMs) {
  if (!isBusinessWhatsappConfigured()) return null;

  const key = String(timeoutMs || "default");

  if (!clients.has(key)) {
    clients.set(
      key,
      createWhatsAppClient({
        baseUrl: process.env.HEXATECH_PLATFORM_URL,
        apiKey: process.env.HEXATECH_PLATFORM_API_KEY,
        ...(timeoutMs ? { timeoutMs } : {}),
      }),
    );
  }

  return clients.get(key);
}

export const NOT_CONFIGURED = {
  ok: false,
  code: "unavailable",
  retryable: false,
  status: 503,
  error: "WhatsApp is not set up on this server",
};
