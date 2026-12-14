/*
 * Lists recorded application errors, newest first.
 *   npm run errors            the last 7 days
 *   npm run errors -- 30      the last 30 days
 */
import "dotenv/config";
import { Client } from "pg";

const days = Number(process.argv[2]) || 7;
const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  const { rows } = await client.query(
    `SELECT kind, label, message, stack, path, count, "lastSeenAt"
       FROM error_events
      WHERE "lastSeenAt" > NOW() - make_interval(days => $1)
      ORDER BY "lastSeenAt" DESC
      LIMIT 50`,
    [days],
  );

  if (!rows.length) console.log(`No errors in the last ${days} days.`);
  for (const row of rows) {
    console.log(`\n${row.lastSeenAt.toISOString()}  ${row.kind}  x${row.count}  ${row.path || ""}`);
    console.log(`  ${[row.label, row.message].filter(Boolean).join(" ")}`);
    const frame = row.stack?.split("\n").find((line) => /^\s+at /.test(line));
    if (frame) console.log(`  ${frame.trim()}`);
  }
} finally {
  await client.end();
}
