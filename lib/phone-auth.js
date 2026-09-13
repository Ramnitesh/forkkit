import {
  requestPhoneOtp,
  verifyPhoneOtp,
} from "@hexatech-dev/shared/auth-client";
import { supabase, toE164 } from "./supabase";

export async function requestLoginOtp(localDigits) {
  await requestPhoneOtp({
    supabase,
    phone: toE164(localDigits),
    product: "indocia",
  });
}

export async function verifyLoginOtp(localDigits, code) {
  await verifyPhoneOtp({ supabase, phone: toE164(localDigits), token: code });

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session?.access_token) {
    throw error || new Error("Unable to establish phone session");
  }

  return data.session.access_token;
}
