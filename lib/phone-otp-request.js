export async function requestLoginOtp(localDigits, options = {}) {
  const {
    requireUserExists = true,
    forPartner = false,
    allowExistingUser = false,
  } = options;
  const rawPhone = String(localDigits || "").trim();

  const response = await fetch("/api/auth/otp/request", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      phone: rawPhone,
      requireUserExists,
      allowExistingUser,
      /* Partner accounts are keyed separately from store users, so the
       * same number may sign into both portals. Skip the `users` check. */
      forPartner,
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Unable to send OTP");
  }

  return data;
}
