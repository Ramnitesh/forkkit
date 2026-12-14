#!/usr/bin/env node

import "dotenv/config";
import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runMigrationStatus,
} from "../../lib/core/migration-runner.mjs";

const testUrl =
  process.env.TEST_DATABASE_URL ||
  process.env.DISPOSABLE_DATABASE_URL;

if (
  process.env.ALLOW_LIVE_DATABASE_TESTS !== "true" ||
  !testUrl
) {
  console.error(
    "Live database verification refused: set ALLOW_LIVE_DATABASE_TESTS=true and TEST_DATABASE_URL/DISPOSABLE_DATABASE_URL to a disposable database copy.",
  );
  process.exit(2);
}

const client = new pg.Client({ connectionString: testUrl });

try {
  await client.connect();
  await client.query("SELECT 1");

  const { rows } = await client.query(
    `
      SELECT COUNT(*)::int AS route_schema_migrations
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = 'schema_migrations'
    `,
  );
  const here = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.resolve(here, "../../migrations");
  const migrationStatus = await runMigrationStatus(client, migrationsDir);
  const requiredTables = await client.query(
    `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ANY($1::text[])
    `,
    [["platform_sessions", "auth_rate_limits"]],
  );
  const presentTables = new Set(
    requiredTables.rows.map((row) => row.table_name),
  );

  console.log("Disposable database is reachable.");
  console.log(
    `schema_migrations table present: ${rows[0].route_schema_migrations > 0 ? "yes" : "no"}`,
  );
  console.log("Migration status:");
  for (const migration of migrationStatus) {
    console.log(`  ${migration.id}: ${migration.status}`);
  }
  console.log(
    `platform_sessions table present: ${presentTables.has("platform_sessions") ? "yes" : "no"}`,
  );
  console.log(
    `auth_rate_limits table present: ${presentTables.has("auth_rate_limits") ? "yes" : "no"}`,
  );
  console.log(
    "No migration, seed, OTP, payment, or API mutation was executed.",
  );
} catch (error) {
  console.error(error?.message || error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
