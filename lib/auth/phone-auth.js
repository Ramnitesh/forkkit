import { verifyPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { supabase, toE164 } from "../core/supabase";

export { requestLoginOtp } from "./phone-otp-request";

export async function verifyLoginOtp(localDigits, code) {
  await verifyPhoneOtp({ supabase, phone: toE164(localDigits), token: code });

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session?.access_token) {
    throw error || new Error("Unable to establish phone session");
  }

  return data.session.access_token;
}
