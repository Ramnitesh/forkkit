import { getDb } from "@/lib/core/mongodb";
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

  return rows[0] ? { device: rows[0] } : refuse();
}
