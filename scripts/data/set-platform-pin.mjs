/*
 * Sets the sign-in PIN of a platform administrator, using DATABASE_URL.
 * For the first PIN, or when OTP is not available.
 *   npm run platform:pin
 */
import "dotenv/config";
import readline from "node:readline";
import pg from "pg";

import { hashPassword } from "../../lib/auth/password.mjs";
import { phoneLookupValues } from "../../lib/core/phone.js";
import { platformPinProblem } from "../../lib/platform/platform-pin.mjs";

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) {
  console.error("Missing DATABASE_URL or POSTGRES_URL.");
  process.exit(1);
}

let hidden = false;
const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
const write = terminal._writeToOutput.bind(terminal);
terminal._writeToOutput = (text) => {
  if (!hidden) write(text);
};

const ask = (question, { secret = false } = {}) =>
  new Promise((resolve) => {
    terminal.question(question, (answer) => {
      if (secret) process.stdout.write("\n");
      hidden = false;
      resolve(answer.trim());
    });
    hidden = secret;
  });

const client = new pg.Client({ connectionString });

try {
  console.log(`Database host: ${new URL(connectionString).host}`);
  const phone = await ask("Administrator mobile number: ");
  const pin = await ask("New 4-digit PIN: ", { secret: true });

  const problem = platformPinProblem(pin);
  if (problem) throw new Error(problem);
  if (pin !== (await ask("Repeat the PIN: ", { secret: true }))) {
    throw new Error("The PINs do not match");
  }

  await client.connect();
  const { rowCount } = await client.query(
    `UPDATE users
        SET "loginPinHash" = $1, "loginPinFailedAttempts" = 0, "loginPinLockedUntil" = NULL
      WHERE phone = ANY($2::text[])
        AND role = 'admin'
        AND "tenantId" IS NULL
        AND "isActive" IS NOT FALSE`,
    [hashPassword(pin), phoneLookupValues(phone)],
  );

  if (!rowCount) throw new Error("No active platform administrator has that number");
  console.log("PIN saved.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  terminal.close();
  await client.end().catch(() => {});
}
