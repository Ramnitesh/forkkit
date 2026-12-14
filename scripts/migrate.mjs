#!/usr/bin/env node

import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

import {
  applyMigrations,
  runMigrationStatus,
} from "../lib/core/migration-runner.mjs";

const connectionString =
  process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  console.error("Missing DATABASE_URL or POSTGRES_URL.");
  process.exit(1);
}

const command = process.argv[2] || "status";
const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, "../migrations");
const client = new pg.Client({ connectionString });

async function main() {
  await client.connect();

  if (command === "status") {
    const status = await runMigrationStatus(client, migrationsDir);
    console.table(status);
    return;
  }

  if (command === "up") {
    const applied = await applyMigrations(client, migrationsDir);
    if (!applied.length) {
      console.log("No pending migrations.");
    } else {
      console.log(`Applied migrations: ${applied.join(", ")}`);
    }
    return;
  }

  console.error('Usage: node scripts/migrate.mjs status|up');
  process.exitCode = 2;
}

main()
  .catch((error) => {
    console.error(error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end().catch(() => {});
  });
