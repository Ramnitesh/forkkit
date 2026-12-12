import { getJwtSecret } from "./lib/jwt-secret.mjs";
import { checkStartupConfig } from "./lib/startup-config.mjs";

export async function register() {
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NEXT_RUNTIME === "edge"
  ) {
    return;
  }

  getJwtSecret();
  for (const warning of checkStartupConfig()) console.warn(`[config] ${warning}`);
}
