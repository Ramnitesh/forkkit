/*
 * Who may move a partner team member. Runs against a disposable database. See
 * database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const partners = await import("../../../lib/partner/partners.js");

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
});

after(() => db?.end());

const phone = () => `9${randomInt(100000000, 999999999)}`;

async function partner(name) {
  const registered = await partners.registerPartner({ name, phone: phone() });
  assert.equal(registered.ok, true, registered.error);
  const approved = await partners.approvePartnerAccount(registered.account.id);
  return approved.account;
}

const add = (recruiter, accountType, number) =>
  partners.createTeamMember({ recruiter, accountType, name: "Member", phone: number });

for (const accountType of ["agent", "manager"]) {
  test(`another partner cannot take a team's ${accountType}`, async () => {
    const [alpha, beta] = [await partner("Alpha"), await partner("Beta")];
    const number = phone();
    const added = await add(alpha, accountType, number);

    const taken = await add(beta, accountType, number);

    assert.equal(taken.ok, false);
    const member = await partners.getPartnerAccountById(added.account.id);
    assert.equal(member.teamOwnerId, alpha.id);
    assert.equal(member.recruitedBy, alpha.id);
  });
}

test("a partner and their manager can still re-add their own member", async () => {
  const alpha = await partner("Alpha");
  const manager = (await add(alpha, "manager", phone())).account;
  const number = phone();
  const added = await add(alpha, "agent", number);

  const moved = await add(manager, "agent", number);

  assert.equal(moved.ok, true, moved.error);
  assert.equal(moved.account.id, added.account.id);
  assert.equal(moved.account.teamOwnerId, alpha.id);
  assert.equal(moved.account.managerId, manager.id);
});
