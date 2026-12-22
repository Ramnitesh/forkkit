import { getDb } from "@/lib/core/mongodb";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import {
  consumeDistributedFixedWindow,
  getRequestIp,
} from "@/lib/core/rate-limit.mjs";

/**
 * Look up the registered fingerprint device for an ADMS request (`?SN=`).
 * The serial number is the only credential the device sends, so an unknown or
 * inactive serial gets nothing stored. Returns { device } or { response }.
 */
export async function requireAdmsDevice(request) {
  const url = new URL(request.url);
  const serial = (url.searchParams.get("SN") || "").trim().slice(0, 64);
  const refuse = () => ({ response: new Response("FORBIDDEN", { status: 403 }) });

  if (!serial) return refuse();

  const db = getDb();

  const ip = getRequestIp(request);
  const limit = await consumeDistributedFixedWindow({
    db,
    key: `adms:${serial}:${ip}`,
    limit: 600,
    windowMs: 10 * 60 * 1000,
  });

  if (!limit.allowed) return { response: new Response("BUSY", { status: 429 }) };

  const { rows } = await db.query(
    `
      UPDATE attendance_devices
      SET "lastSeenAt" = $2
      WHERE "serialNumber" = $1 AND active = true
      RETURNING id, "tenantId", "outletId"
    `,
    [serial, new Date().toISOString()],
  );

  if (!rows[0]) {
    /* Helps debug a mistyped serial; nothing from the request is stored. */
    console.warn(`ADMS request from unregistered serial ${serial.slice(0, 20)}`);
    return refuse();
  }

  /* A business that has not bought (or let lapse) the feature stores nothing. */
  const enabled = await getTenantEnabledModules(rows[0].tenantId);

  return enabled.includes(BIOMETRIC_ATTENDANCE_KEY)
    ? { device: rows[0] }
    : refuse();
}
