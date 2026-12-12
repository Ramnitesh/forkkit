import { getJwtSecret } from "./lib/jwt-secret.mjs";

export async function register() {
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NEXT_RUNTIME === "edge"
  ) {
    return;
  }

  getJwtSecret();
}
