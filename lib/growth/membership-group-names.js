/*
 * Group names are unique in a store, ignoring case and surrounding spaces, so
 * shared memberships can be told apart.
 *
 * ensureSchema() owns the membership tables, so the index lives here and not in
 * migrations/, which run before those tables exist on a new database.
 */
const INDEX = "membership_groups_tenant_name_key";

export const GROUP_NAME_TAKEN = "A group with this name already exists";

export const isGroupNameConflict = (error) =>
  error?.code === "23505" && error?.constraint === INDEX;

export async function ensureGroupNameIndex(db) {
  const { rows } = await db.query("SELECT to_regclass($1) AS found", [INDEX]);

  if (rows[0]?.found) return;

  /* Older duplicates keep the first name; later ones get a number. */
  for (let pass = 0; pass < 5; pass += 1) {
    const { rowCount } = await db.query(`
      WITH ranked AS (
        SELECT id, ROW_NUMBER() OVER (
          PARTITION BY "tenantId", lower(btrim(name))
          ORDER BY "createdAt", id
        ) AS n
        FROM membership_groups
      )
      UPDATE membership_groups g
      SET name = btrim(g.name) || ' (' || ranked.n || ')'
      FROM ranked
      WHERE g.id = ranked.id AND ranked.n > 1
    `);

    if (!rowCount) break;
  }

  await db.query(
    `CREATE UNIQUE INDEX IF NOT EXISTS ${INDEX} ON membership_groups ("tenantId", lower(btrim(name)))`,
  );
}

/** True when another group of the store already uses `name`. */
export async function groupNameTaken(db, tenantId, name, exceptId = null) {
  const { rows } = await db.query(
    `
      SELECT 1 FROM membership_groups
      WHERE "tenantId" = $1 AND lower(btrim(name)) = lower(btrim($2))
        AND ($3::text IS NULL OR id <> $3)
      LIMIT 1
    `,
    [tenantId, String(name || ""), exceptId],
  );

  return rows.length > 0;
}

export async function groupBelongsToStore(db, tenantId, groupId) {
  const { rows } = await db.query(
    `SELECT 1 FROM membership_groups WHERE id = $1 AND "tenantId" = $2`,
    [groupId, tenantId],
  );

  return rows.length > 0;
}
