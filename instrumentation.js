import { getJwtSecret } from "./lib/auth/jwt-secret.mjs";
import { checkStartupConfig } from "./lib/core/startup-config.mjs";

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

  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startErrorTracking } = await import("./lib/core/server-error-tracking");
    startErrorTracking();
  }
}

/** Errors no route caught, with the path they happened on. */
export async function onRequestError(error, request) {
  /* The import stays inside this check so the edge build leaves it out. */
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production") {
    const { errorRecorder } = await import("./lib/core/server-error-tracking");
    await errorRecorder()({ kind: "server", error, path: request?.path });
  }
}
