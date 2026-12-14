/*
 * Browser tests against a production build of the app.
 *
 *   npm run test:e2e              build, set up, run every test, clean up
 *   npm run test:e2e -- --serve   build, set up and stay running for debugging
 *
 * The app is built from a copy without any .env file and is given only the
 * settings below, so real SMS, WhatsApp, payment and push keys cannot be used.
 * It has its own database (dropped afterwards) and its own ports.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const app = join(tmpdir(), "indocia-e2e");
const serveOnly = process.argv.includes("--serve");
const skipBuild = process.argv.includes("--skip-build");
const playwrightArgs = process.argv.slice(2).filter((arg) => !["--serve", "--skip-build"].includes(arg));

const APP_PORT = 3998;
const STUB_PORT = 3997;
const DATABASE = "forkkit_e2e";
const pgHost = process.env.E2E_POSTGRES || `postgres://${userInfo().username}@localhost:5432`;
const databaseUrl = `${pgHost}/${DATABASE}`;

const vapid = createRequire(import.meta.url)("web-push").generateVAPIDKeys();

const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  NEXT_TELEMETRY_DISABLED: "1",
  DATABASE_URL: databaseUrl,
  JWT_SECRET: "e2e-only-high-entropy-secret-for-browser-tests",
  SUPABASE_URL: `http://127.0.0.1:${STUB_PORT}`,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${STUB_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key",
  WEB_PUSH_PUBLIC_KEY: vapid.publicKey,
  WEB_PUSH_PRIVATE_KEY: vapid.privateKey,
  WEB_PUSH_SUBJECT: "mailto:e2e@example.com",
  /* A typical host runs on UTC while stores are in India. */
  TZ: "UTC",
  PGTZ: "UTC",
};

const run = (command, args, options = {}) =>
  execFileSync(command, args, { stdio: ["ignore", "pipe", "pipe"], env, cwd: app, maxBuffer: 64 * 1024 * 1024, ...options });

function copyApp() {
  mkdirSync(app, { recursive: true });
  for (const entry of readdirSync(app)) {
    if (entry !== ".next") rmSync(join(app, entry), { recursive: true, force: true });
  }
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root })
    .toString()
    .split("\0")
    .filter((file) => file && !/(^|\/)\.env/.test(file) && existsSync(join(root, file)));
  for (const file of files) cpSync(join(root, file), join(app, file));
  symlinkSync(join(root, "node_modules"), join(app, "node_modules"));
  /* `next start` does not need the standalone bundle, and tracing it fails
     through the node_modules link. */
  const config = join(app, "next.config.js");
  writeFileSync(config, readFileSync(config, "utf8").replace('output: "standalone",', ""));
}

const children = [];
function start(command, args, log) {
  const out = openSync(join(app, log), "w");
  const child = spawn(command, args, { cwd: app, env, stdio: ["ignore", out, out] });
  children.push(child);
  return child;
}

function cleanUp() {
  for (const child of children) child.kill();
  spawnSync("dropdb", ["--if-exists", "--force", DATABASE]);
}

async function waitFor(url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`${url} did not start; see ${app}/server.log`);
}

process.on("SIGINT", () => { cleanUp(); process.exit(130); });
process.on("SIGTERM", () => { cleanUp(); process.exit(143); });

let status = 1;
try {
  console.log("copying the app");
  copyApp();
  console.log("preparing the database");
  spawnSync("dropdb", ["--if-exists", "--force", DATABASE]);
  run("createdb", [DATABASE]);
  run("node", ["--import", "./tests/integration/resolve-aliases.mjs", "lib/seed/seed.js"], {
    env: { ...env, ALLOW_DEMO_SEED: "true" },
  });
  run("node", ["scripts/migrate.mjs", "up"]);
  console.log(run("node", ["tests/e2e/setup-data.mjs"]).toString().trim());

  if (!skipBuild) {
    console.log("building");
    run("npm", ["run", "build"]);
  }
  start("node", ["scripts/testing/supabase-stub.mjs", String(STUB_PORT)], "stub.log");
  start("npx", ["next", "start", "-p", String(APP_PORT)], "server.log");
  await waitFor(`http://localhost:${APP_PORT}/api/health`);

  const testEnv = {
    ...process.env,
    E2E_BASE_URL: `http://localhost:${APP_PORT}`,
    E2E_DATABASE_URL: databaseUrl,
  };
  if (serveOnly) {
    console.log(`ready on ${testEnv.E2E_BASE_URL} (server log: ${app}/server.log). Ctrl+C to stop.`);
    await new Promise(() => {});
  }
  status = spawnSync("npx", ["playwright", "test", ...playwrightArgs], { cwd: root, env: testEnv, stdio: "inherit" }).status ?? 1;
  console.log(`server log: ${app}/server.log`);
} catch (error) {
  console.error(error.stderr?.toString() || error.stdout?.toString() || error.message);
} finally {
  cleanUp();
}
process.exit(status);
