export function resolveCheckoutMode(availableModes, requestedMode) {
  const modes = Array.isArray(availableModes)
    ? availableModes.filter(Boolean)
    : [];
  const requested = String(requestedMode || "").trim().toLowerCase();

  if (modes.includes(requested)) return requested;
  if (modes.includes("pickup")) return "pickup";
  return modes[0] || "pickup";
}

export function validateCheckoutModeDetails(mode, customer) {
  if (mode === "dine-in" && !customer?.tableNumber) {
    return {
      ok: false,
      error: "table number is required",
    };
  }

  if (mode === "delivery" && !String(customer?.address || "").trim()) {
    return {
      ok: false,
      error: "delivery address is required",
    };
  }

  return { ok: true, mode };
}

export function resolveStorefrontIdentity({
  jwtCustomerId = null,
  jwtPhone = null,
  submittedPhone,
  accountRow = null,
  typedName = "",
  jwtName = "",
}) {
  if (!jwtCustomerId && accountRow) {
    return {
      ok: false,
      code: "otp_required",
      error: "Please verify the OTP sent to this number to continue",
    };
  }

  if (
    jwtCustomerId &&
    jwtPhone &&
    jwtPhone !== submittedPhone
  ) {
    return {
      ok: false,
      code: "phone_mismatch",
      error: "phone mismatch",
    };
  }

  const resolvedName = String(typedName || accountRow?.name || jwtName || "").trim();

  if (!resolvedName) {
    return {
      ok: false,
      code: "name_required",
      error: "Please enter your name",
    };
  }

  return {
    ok: true,
    resolvedName,
  };
}
