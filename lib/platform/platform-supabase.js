import { createAppSupabaseClient } from "@hexatech-dev/shared/auth-client";
import { supabaseAnonKey, supabaseUrl } from "../core/supabase-config";

export function createPlatformOtpSupabaseClient() {
  return createAppSupabaseClient({
    supabaseUrl,
    supabaseAnonKey,
    storageKey: "indocia-platform-otp",
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  });
}
