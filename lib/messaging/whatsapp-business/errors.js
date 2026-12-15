import { err } from "@/api/_lib/helpers";

/** The platform's reason, passed on with its own status and machine code. */
export const platformError = (result) =>
  err(result.error || "WhatsApp request failed", result.status || 502, result.code);
