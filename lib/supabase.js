import { createAppSupabaseClient } from "@hexatech-dev/shared/auth-client";
import { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl, toE164 } from "./supabase-config";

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
  /* In memory only: this session alone can sign a business or partner in
     without the PIN, so it must never be written to localStorage. */
  persistSession: false,
});

export { SupabaseClient };
export { toE164 };
