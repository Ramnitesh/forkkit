#!/usr/bin/env node
/**
 * Puts the names of products and categories already saved into title case,
 * the way they are now saved (lib/core/title-case.mjs). Slugs do not change,
 * since they carry no capitals.
 *
 *   node --env-file=.env scripts/data/title-case-catalog-names.mjs            # report only
 *   node --env-file=.env scripts/data/title-case-catalog-names.mjs --apply    # write the changes
 *
 *   --tenant <slug>  one store only
 *
 * Dry run is the default. Names that are already in title case, or that keep
 * their own capitals (UPI, iPhone), are left as they are.
 */
import { catalogName } from "../../lib/catalog/display-names.js";

const argv = process.argv.slice(2);
const APPLY = argv.includes("--apply");
const slugAt = argv.indexOf("--tenant");
const TENANT_SLUG = slugAt === -1 ? null : argv[slugAt + 1];

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

const scope = TENANT_SLUG
  ? { clause: `AND "tenantId" = (SELECT id FROM tenants WHERE slug = $1 LIMIT 1)`, params: [TENANT_SLUG] }
  : { clause: "", params: [] };

let total = 0;

for (const table of ["categories", "products"]) {
  const { rows } = await pool.query(
    `SELECT id, name FROM ${table} WHERE name IS NOT NULL ${scope.clause}`,
    scope.params,
  );

  const changes = rows
    .map((row) => ({ id: row.id, from: row.name, to: catalogName(row.name) }))
    .filter((change) => change.to && change.to !== change.from);

  console.log(`${table}: ${changes.length} of ${rows.length} names would change`);
  changes.slice(0, 10).forEach((change) => console.log(`  "${change.from}" -> "${change.to}"`));

  if (APPLY) {
    for (const change of changes) {
      await pool.query(`UPDATE ${table} SET name = $2 WHERE id = $1`, [change.id, change.to]);
    }
  }

  total += changes.length;
}

console.log(APPLY ? `Updated ${total} names.` : `Dry run: nothing written. Add --apply to update ${total} names.`);

await pool.end();
