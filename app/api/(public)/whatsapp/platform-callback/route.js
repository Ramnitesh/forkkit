import { verifyWhatsAppCallback } from "@hexatech-dev/shared/whatsapp-callbacks";

import { ensureSchema } from "@/lib/core/mongodb";
import { normalizePhone } from "@/lib/core/phone";
import {
  claimCallback,
  recordOptOut,
  releaseCallback,
  saveConnection,
} from "@/lib/messaging/whatsapp-business/connection-store";

/*
 * Delivery and connection events from hexatech-platform.
 *
 * The signature is checked against the raw bytes, so the body is read as text
 * and never re-serialised. Delivery is at-least-once: a webhook-id already
 * seen is acknowledged without being handled again. Unknown event types are
 * acknowledged and ignored.
 */
const reply = (status) => new Response(null, { status });

export async function POST(request) {
  const secret = process.env.PLATFORM_CALLBACK_SECRET;
  if (!secret) return reply(503);

  const raw = await request.text();
  const result = verifyWhatsAppCallback(raw, request.headers, secret);
  if (!result.ok) return reply(401);

  try {
    await ensureSchema();

    if (await claimCallback(result.id)) return reply(204);

    const event = result.event;
    const tenantId = String(event.businessId || "");

    if (event.type === "connection.status" && tenantId) {
      await saveConnection(tenantId, event);
    } else if (event.type === "message.opt_out_signal" && tenantId) {
      const phone = normalizePhone(event.phoneNumber);
      if (phone) await recordOptOut(tenantId, phone);
    }
    /* message.status: no customer-message table to update yet. */

    return reply(204);
  } catch (e) {
    /* A non-2xx makes the platform retry, which is what we want here. */
    console.error("WhatsApp callback error:", e);
    await releaseCallback(result.id).catch(() => {});
    return reply(500);
  }
}
