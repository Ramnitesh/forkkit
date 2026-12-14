import { verifyPhoneOtp } from "@hexatech-dev/shared/auth-client";
import { createPlatformOtpSupabaseClient } from "./platform-supabase";
import { toE164 } from "../core/supabase-config";

export async function requestPlatformLoginOtp(phone) {
  const response = await fetch("/api/platform/login/otp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ phone }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Unable to send OTP");
  }

  return data;
}

export async function verifyPlatformLoginOtp(localDigits, code) {
  const supabase = createPlatformOtpSupabaseClient();

  await verifyPhoneOtp({
    supabase,
    phone: toE164(localDigits),
    token: code,
  });

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session?.access_token) {
    throw error || new Error("Unable to establish phone verification");
  }

  return data.session.access_token;
}
