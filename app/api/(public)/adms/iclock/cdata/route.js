import { getDb } from "@/lib/core/mongodb";
import { requireAdmsDevice } from "@/api/_lib/adms-device";
import { parseAttLog } from "@/lib/business/biometric-attendance";
import { recordPunches } from "@/lib/business/biometric-ingest";

/*
 * ZKTeco / eSSL "ADMS" push endpoint. Devices call /iclock/cdata (rewritten to
 * this route in next.config.js). Replies are plain text, not JSON.
 */

const text = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });

/** Handshake: tells the device what to send and how often. */
export async function GET(request) {
  const { response } = await requireAdmsDevice(request);
  if (response) return response;

  const serial = new URL(request.url).searchParams.get("SN");

  return text(
    [
      `GET OPTION FROM: ${serial}`,
      "ATTLOGStamp=None",
      "OPERLOGStamp=9999",
      "ATTPHOTOStamp=None",
      "ErrorDelay=30",
      "Delay=10",
      "TransTimes=00:00;14:05",
      "TransInterval=1",
      "TransFlag=TransData AttLog",
      "TimeZone=330",
      "Realtime=1",
      "Encrypt=None",
    ].join("\n"),
  );
}

/** Punch upload. Anything other than the attendance table is acknowledged and dropped. */
export async function POST(request) {
  const { device, response } = await requireAdmsDevice(request);
  if (response) return response;

  const table = new URL(request.url).searchParams.get("table");

  if (table !== "ATTLOG") return text("OK");

  try {
    const body = await request.text();
    const punches = parseAttLog(body);
    const db = getDb();

    const { stored } = await recordPunches(db, device, punches);

    if (punches.length) {
      await db.query(
        `UPDATE attendance_devices SET "lastPunchAt" = $2 WHERE id = $1`,
        [device.id, new Date().toISOString()],
      );
    }

    return text(`OK: ${stored}`);
  } catch (e) {
    console.error("ADMS punch error:", e);
    /* Not OK, so the device keeps the punches and retries. */
    return text("ERROR", 500);
  }
}
