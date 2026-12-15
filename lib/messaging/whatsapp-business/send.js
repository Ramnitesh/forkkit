/*
 * Send an approved template to a customer FROM THE BUSINESS'S OWN number.
 *
 * Consent lives here, before the platform call. There is deliberately no
 * fallback to a shared number: a failure comes back as { ok: false, code } for
 * the caller to show or retry with the same idempotencyKey.
 */
import { normalizePhone } from "@/lib/core/phone";

import { getBusinessWhatsappClient, NOT_CONFIGURED } from "./client";
import { isOptedOut } from "./connection-store";

export async function sendCustomerTemplate({
  tenantId,
  to,
  templateName,
  languageCode = "en",
  params,
  idempotencyKey,
}) {
  const client = getBusinessWhatsappClient();
  if (!client) return NOT_CONFIGURED;

  const phone = normalizePhone(to);
  if (!phone) {
    return { ok: false, code: "invalid_request", retryable: false, status: 400, error: "Invalid phone number" };
  }

  if (await isOptedOut(tenantId, phone)) {
    return { ok: false, code: "opted_out", retryable: false, status: 409, error: "Customer opted out" };
  }

  return client.sendToBusiness(tenantId, {
    to: phone,
    templateName,
    languageCode,
    params,
    idempotencyKey,
  });
}
