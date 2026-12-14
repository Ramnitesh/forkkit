import { normalizePhone } from "./phone";

export const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
export const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
}

if (!supabaseAnonKey) {
  throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set");
}

export function toE164(phone, countryCode = "+91") {
  const value = String(phone || "").trim();

  if (value.startsWith("+")) return normalizePhone(value);

  return `${countryCode}${value.replace(/\D/g, "")}`;
}
