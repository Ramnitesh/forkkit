/*
 * Fingerprint-device attendance against a disposable database. See
 * ../system/database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const cdata = await import("../../../app/api/(public)/adms/iclock/cdata/route.js");
const importRoute = await import("../../../app/api/(private)/business/team/biometric/devices/[id]/import/route.js");
const { signToken } = await import("../../../lib/auth/jwt.mjs");
const getrequest = await import("../../../app/api/(public)/adms/iclock/getrequest/route.js");
const { replayUnmatchedPunches } = await import("../../../lib/business/biometric-ingest.js");

const ID = `bio${Date.now()}`;
const T1 = `${ID}t1`;
const T2 = `${ID}t2`;
const SN1 = `SN${ID}A`;
const SN2 = `SN${ID}B`;
const STAFF1 = `${ID}u1`;
const STAFF2 = `${ID}u2`;

let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }

  for (const t of [T1, T2]) {
    await db.query(`INSERT INTO tenants (id, slug, name) VALUES ($1, $1, 'Store')`, [t]);
  }
  for (const t of [T1, T2]) {
    await db.query(
      `INSERT INTO feature_activations (id, "tenantId", "featureKey", status, "startedAt", "createdAt")
       VALUES ($1, $2, 'biometricAttendance', 'active', NOW()::text, NOW()::text)`,
      [`${t}fa`, t],
    );
  }
  await db.query(
    `INSERT INTO users (id, "tenantId", phone, name, role, "biometricPin")
     VALUES ($1, $2, $3, 'Asha', 'staff', '12'), ($4, $5, $6, 'Other', 'staff', '12')`,
    [STAFF1, T1, `98${ID.slice(-8)}`, STAFF2, T2, `97${ID.slice(-8)}`],
  );
  await db.query(
    `INSERT INTO attendance_devices (id, "tenantId", name, "serialNumber", "createdAt")
     VALUES ($1, $2, 'Door', $3, NOW()::text), ($4, $5, 'Door', $6, NOW()::text)`,
    [`${ID}d1`, T1, SN1, `${ID}d2`, T2, SN2],
  );
});

after(async () => {
  await db?.query(`DELETE FROM tenants WHERE id = ANY($1)`, [[T1, T2]]);
  await db?.query(`DELETE FROM users WHERE id = ANY($1)`, [[STAFF1, STAFF2]]);
  await db?.end();
});

const push = (sn, lines, table = "ATTLOG") =>
  cdata.POST(
    new Request(`https://example.test/iclock/cdata?SN=${sn}&table=${table}`, {
      method: "POST",
      body: lines.join("\n"),
    }),
  );

const record = async (userId, date) =>
  (
    await db.query(
      `SELECT "checkIn", "checkOut", status, note FROM staff_attendance WHERE "userId" = $1 AND date = $2`,
      [userId, date],
    )
  ).rows[0];

test("an unknown or paused serial is refused and stores nothing", async () => {
  assert.equal((await push("NOPE1234", ["12\t2026-12-22 09:00:00\t0\t1"])).status, 403);

  await db.query(`UPDATE attendance_devices SET active = false WHERE "serialNumber" = $1`, [SN1]);
  assert.equal((await push(SN1, ["12\t2026-12-22 09:00:00\t0\t1"])).status, 403);
  await db.query(`UPDATE attendance_devices SET active = true WHERE "serialNumber" = $1`, [SN1]);

  const { rows } = await db.query(`SELECT 1 FROM attendance_punches WHERE "tenantId" = $1`, [T1]);
  assert.equal(rows.length, 0);

  const poll = await getrequest.GET(new Request("https://example.test/iclock/getrequest?SN=NOPE1234"));
  assert.equal(poll.status, 403);
});

test("first punch checks in, a later one checks out, replays change nothing", async () => {
  const day = "2026-12-22";

  assert.equal((await push(SN1, [`12\t${day} 09:03:41\t0\t1`])).status, 200);
  assert.deepEqual(
    { ...(await record(STAFF1, day)) },
    { checkIn: "09:03", checkOut: null, status: "present", note: "biometric" },
  );

  await push(SN1, [`12\t${day} 18:10:00\t1\t1`]);
  await push(SN1, [`12\t${day} 09:03:41\t0\t1`, `12\t${day} 18:10:00\t1\t1`]);

  const rec = await record(STAFF1, day);
  assert.equal(rec.checkIn, "09:03");
  assert.equal(rec.checkOut, "18:10");

  const { rows } = await db.query(`SELECT 1 FROM attendance_punches WHERE "deviceId" = $1`, [`${ID}d1`]);
  assert.equal(rows.length, 2);
});

test("the same PIN on another business's device does not touch this business", async () => {
  const day = "2026-12-23";
  await push(SN2, [`12\t${day} 10:00:00\t0\t1`]);

  assert.equal((await record(STAFF1, day)), undefined);
  assert.equal((await record(STAFF2, day)).checkIn, "10:00");
});

test("a punch from an unmapped PIN is kept, then applied once mapped", async () => {
  const day = "2026-12-24";

  await push(SN1, [`77\t${day} 09:30:00\t0\t1`, `77\t${day} 17:45:00\t1\t1`]);

  const { rows } = await db.query(
    `SELECT "userId" FROM attendance_punches WHERE "tenantId" = $1 AND "devicePin" = '77'`,
    [T1],
  );
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.userId === null));

  await db.query(`UPDATE users SET "biometricPin" = '77' WHERE id = $1`, [STAFF1]);
  assert.equal(await replayUnmatchedPunches(db, T1, "77", STAFF1), 2);

  const rec = await record(STAFF1, day);
  assert.equal(rec.checkIn, "09:30");
  assert.equal(rec.checkOut, "17:45");
});

test("a business without the feature stores nothing", async () => {
  await db.query(`DELETE FROM feature_activations WHERE "tenantId" = $1`, [T2]);

  assert.equal((await push(SN2, ["12\t2026-12-25 10:00:00\t0\t1"])).status, 403);
  assert.equal(await record(STAFF2, "2026-12-25"), undefined);
});

test("tables other than ATTLOG are acknowledged and ignored", async () => {
  const res = await push(SN1, ["USER PIN=1\tName=x"], "OPERLOG");
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "OK");
});

test("importing a USB export applies punches, twice adds nothing, and another business's device is 404", async () => {
  const day = "2026-12-26";
  const owner = signToken({ userId: "o", tenantId: T1, role: "owner", aud: "business" });
  const send = (deviceId, punchFile, token = owner) =>
    importRoute.POST(
      new Request("https://example.test/import", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ punchFile }),
      }),
      { params: Promise.resolve({ id: deviceId }) },
    );
  const file = `      77\t${day} 09:00:00\t1\t0\r\n      77\t${day} 17:30:00\t1\t0\r\n`;

  const first = await send(`${ID}d1`, file);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).stored, 2);

  const rec = await record(STAFF1, day);
  assert.equal(rec.checkIn, "09:00");
  assert.equal(rec.checkOut, "17:30");

  const again = await (await send(`${ID}d1`, file)).json();
  assert.equal(again.stored, 0);
  assert.equal(again.duplicates, 2);

  assert.equal((await send(`${ID}d2`, file)).status, 404);
  assert.equal((await send(`${ID}d1`, "nothing useful")).status, 400);
});
