import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export function computeChecksum(sql) {
  return crypto.createHash("sha256").update(sql).digest("hex");
}

export function parseMigrationFilename(filename) {
  const match = /^(\d+)_(.+)\.up\.sql$/.exec(filename);
  if (!match) return null;

  return {
    id: `${match[1]}_${match[2].replace(/-/g, "_")}`,
    filename,
  };
}

export async function readMigrationFiles(migrationsDir) {
  const entries = await fs.readdir(migrationsDir, { withFileTypes: true });
  const migrations = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const parsed = parseMigrationFilename(entry.name);
    if (!parsed) continue;

    const upPath = path.join(migrationsDir, entry.name);
    const downFilename = entry.name.replace(/\.up\.sql$/, ".down.sql");
    const downPath = path.join(migrationsDir, downFilename);

    let downSql = null;
    try {
      downSql = await fs.readFile(downPath, "utf8");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }

    migrations.push({
      ...parsed,
      upSql: await fs.readFile(upPath, "utf8"),
      downSql,
      checksum: computeChecksum(await fs.readFile(upPath, "utf8")),
    });
  }

  return migrations.sort((left, right) => left.id.localeCompare(right.id));
}

export function buildMigrationPlan(migrations, appliedRows) {
  const applied = new Map(
    appliedRows.map((row) => [
      row.id,
      { checksum: row.checksum, status: row.status },
    ]),
  );

  for (const row of appliedRows) {
    const migration = migrations.find((item) => item.id === row.id);
    if (row.status === "applied" && migration && migration.checksum !== row.checksum) {
      throw new Error(`Migration checksum mismatch: ${row.id}`);
    }
  }

  return migrations.filter((migration) => {
    const row = applied.get(migration.id);
    return !row || row.status !== "applied";
  });
}

async function tableExists(client, tableName) {
  const { rows } = await client.query(
    `
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = $1
      LIMIT 1
    `,
    [tableName],
  );
  return rows.length > 0;
}

export async function getAppliedMigrations(client) {
  if (!(await tableExists(client, "schema_migrations"))) return [];

  const { rows } = await client.query(
    `
      SELECT id, checksum, status, started_at, applied_at, error
      FROM schema_migrations
      ORDER BY id
    `,
  );
  return rows;
}

export async function runMigrationStatus(client, migrationsDir) {
  const migrations = await readMigrationFiles(migrationsDir);
  const applied = await getAppliedMigrations(client);
  const appliedById = new Map(applied.map((row) => [row.id, row]));

  return migrations.map((migration) => ({
    id: migration.id,
    status: appliedById.get(migration.id)?.status || "pending",
    checksum: migration.checksum,
    applied_at: appliedById.get(migration.id)?.applied_at || null,
  }));
}

export async function applyMigrations(client, migrationsDir) {
  await client.query(
    "SELECT pg_advisory_lock(hashtext('indocia-migrations'))",
  );

  try {
    const migrations = await readMigrationFiles(migrationsDir);
    const applied = await getAppliedMigrations(client);
    const pending = buildMigrationPlan(migrations, applied);

    for (const migration of pending) {
      await client.query("BEGIN");

      try {
        if (await tableExists(client, "schema_migrations")) {
          await client.query(
            `
              INSERT INTO schema_migrations (
                id,
                checksum,
                started_at,
                applied_at,
                status,
                error
              )
              VALUES ($1, $2, NOW(), NULL, 'running', NULL)
              ON CONFLICT (id) DO UPDATE SET
                checksum = EXCLUDED.checksum,
                started_at = EXCLUDED.started_at,
                applied_at = NULL,
                status = 'running',
                error = NULL
            `,
            [migration.id, migration.checksum],
          );
        }

        await client.query(migration.upSql);

        if (await tableExists(client, "schema_migrations")) {
          await client.query(
            `
              INSERT INTO schema_migrations (
                id,
                checksum,
                started_at,
                applied_at,
                status,
                error
              )
              VALUES ($1, $2, NOW(), NOW(), 'applied', NULL)
              ON CONFLICT (id) DO UPDATE SET
                checksum = EXCLUDED.checksum,
                started_at = EXCLUDED.started_at,
                applied_at = EXCLUDED.applied_at,
                status = 'applied',
                error = NULL
            `,
            [migration.id, migration.checksum],
          );
        }

        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");

        if (await tableExists(client, "schema_migrations")) {
          await client.query(
            `
              INSERT INTO schema_migrations (
                id,
                checksum,
                started_at,
                applied_at,
                status,
                error
              )
              VALUES ($1, $2, NOW(), NULL, 'failed', $3)
              ON CONFLICT (id) DO UPDATE SET
                checksum = EXCLUDED.checksum,
                started_at = EXCLUDED.started_at,
                applied_at = NULL,
                status = 'failed',
                error = EXCLUDED.error
            `,
            [
              migration.id,
              migration.checksum,
              error?.message || "Migration failed",
            ],
          );
        }

        throw error;
      }
    }

    return pending.map((migration) => migration.id);
  } finally {
    await client.query(
      "SELECT pg_advisory_unlock(hashtext('indocia-migrations'))",
    );
  }
}
