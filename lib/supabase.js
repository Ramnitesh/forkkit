import { createAppSupabaseClient } from "@hexatech-dev/shared/auth-client";
import { SupabaseClient } from "@supabase/supabase-js";
import { normalizePhone } from "./phone";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
}

if (!supabaseAnonKey) {
  throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set");
}

/**
 * Single Supabase client for the whole unified app (web + native). Post-merge
 * there's one app surface and one identity is either an admin or a driver,
 * never both concurrently in the same session - the old two-client split
 * (adminSupabase/staffSupabase, distinct storageKeys) existed only because
 * admin-web and driver-native used to be separate apps. See CLAUDE.md.
 */
export const supabase = createAppSupabaseClient({
  supabaseUrl,
  supabaseAnonKey,
  storageKey: "jalkhata-auth",
  persistSession: true,
});

export { SupabaseClient };

export function toE164(phone, countryCode = "+91") {
  const value = String(phone || "").trim();

  if (value.startsWith("+")) return normalizePhone(value);

  return `${countryCode}${value.replace(/\D/g, "")}`;
}
