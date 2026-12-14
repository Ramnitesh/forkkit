export const PLATFORM_SESSION_COOKIE = "indocia-platform-session";
export const PLATFORM_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export function getPlatformSessionToken(request) {
  const parsedCookie = request.cookies?.get?.(PLATFORM_SESSION_COOKIE)?.value;

  if (parsedCookie) return parsedCookie;

  const cookieHeader = request.headers?.get?.("cookie") || "";

  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0) continue;

    const name = cookie.slice(0, separator).trim();
    if (name === PLATFORM_SESSION_COOKIE) {
      return cookie.slice(separator + 1).trim() || null;
    }
  }

  return null;
}

export function getPlatformSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PLATFORM_SESSION_MAX_AGE_SECONDS,
  };
}

export async function isPlatformSessionActive(db, payload) {
  if (!payload?.jti || !payload?.userId) return false;

  try {
    const { rows } = await db.query(
      `
        SELECT jti
        FROM platform_sessions
        WHERE jti = $1
          AND "userId" = $2
          AND "revokedAt" IS NULL
          AND "expiresAt" > NOW()
        LIMIT 1
      `,
      [payload.jti, payload.userId],
    );

    return rows.length > 0;
  } catch (error) {
    if (isPlatformSessionTableMissing(error)) return false;
    throw error;
  }
}

export async function createPlatformSessionRecord(db, payload, expiresAtSeconds) {
  if (!payload?.jti || !payload?.userId) {
    throw new Error("Platform session identifier is required.");
  }

  await db.query(
    `
      INSERT INTO platform_sessions (
        jti,
        "userId",
        "issuedAt",
        "expiresAt",
        "revokedAt"
      )
      VALUES ($1, $2, NOW(), TO_TIMESTAMP($3), NULL)
    `,
    [payload.jti, payload.userId, expiresAtSeconds],
  );
}

export function isPlatformSessionTableMissing(error) {
  return (
    error?.code === "42P01" ||
    /relation ["`]?platform_sessions["`]? does not exist/i.test(
      error?.message || "",
    )
  );
}

export async function revokePlatformSession(db, payload) {
  if (!payload?.jti || !payload?.userId) return false;

  const { rowCount } = await db.query(
    `
      UPDATE platform_sessions
      SET "revokedAt" = NOW()
      WHERE jti = $1
        AND "userId" = $2
        AND "revokedAt" IS NULL
    `,
    [payload.jti, payload.userId],
  );

  return Number(rowCount || 0) > 0;
}
