import crypto from "crypto";
import { NextResponse } from "next/server";

import { ensureSchema } from "@/lib/core/mongodb";
import {
  updateWhatsappMessageStatus,
  WHATSAPP_MESSAGE_STATUSES,
} from "@/lib/messaging/whatsapp-messaging";

/*
 * Delivery callback for manual WhatsApp sends.
 *
 * Each send records the provider message id returned by hexatech-platform's
 * WhatsApp API. When delivery is known, POST that id back here with a status;
 * our internal history UUID works too.
 *
 * Configure WHATSAPP_DELIVERY_SECRET here and give the same value to the
 * caller so a third party cannot rewrite send history.
 */

const SECRET = process.env.WHATSAPP_DELIVERY_SECRET || "";

function json(body, status = 200) {
  return NextResponse.json(body, { status });
}

function normalizeStatus(raw) {
  const value = String(raw || "").trim().toLowerCase();

  if (["delivered", "success", "read"].includes(value)) {
    return WHATSAPP_MESSAGE_STATUSES.delivered;
  }

  if (
    ["failed", "failure", "error", "undelivered", "rejected", "expired"].includes(
      value,
    )
  ) {
    return WHATSAPP_MESSAGE_STATUSES.failed;
  }

  if (["sent", "accepted", "queued"].includes(value)) {
    return WHATSAPP_MESSAGE_STATUSES.sent;
  }

  if (["pending", "processing"].includes(value)) {
    return WHATSAPP_MESSAGE_STATUSES.pending;
  }

  return null;
}

function secretMatches(provided) {
  if (!SECRET || !provided) return false;

  const expected = Buffer.from(SECRET);
  const actual = Buffer.from(String(provided));

  return (
    expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
  );
}

export async function POST(request) {
  if (!SECRET) {
    return json(
      { error: "Delivery callback is not configured." },
      503,
    );
  }

  if (!secretMatches(request.headers.get("x-webhook-secret"))) {
    return json({ error: "Invalid webhook secret." }, 401);
  }

  try {
    await ensureSchema();

    const body = await request.json();
    const messageId = String(body.messageId || body.id || "").trim();
    const status = normalizeStatus(body.status || body.deliveryStatus);

    if (!messageId) {
      return json({ error: "messageId is required." }, 400);
    }

    if (!status) {
      return json({ error: "Unknown delivery status." }, 400);
    }

    const updated = await updateWhatsappMessageStatus({
      messageId,
      status,
      error: status === WHATSAPP_MESSAGE_STATUSES.failed
        ? String(body.error || body.reason || "Delivery failed").slice(0, 1000)
        : null,
    });

    if (!updated) {
      return json({ error: "Message not found." }, 404);
    }

    return json({ success: true, messageId, status: updated.status });
  } catch (error) {
    console.error("WHATSAPP DELIVERY CALLBACK ERROR:", error);

    return json(
      { error: error?.message || "Unable to record delivery status." },
      500,
    );
  }
}

export async function GET() {
  return json({
    success: true,
    configured: Boolean(SECRET),
    endpoint: "/api/whatsapp/delivery",
  });
}
