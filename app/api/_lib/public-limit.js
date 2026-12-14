import { NextResponse } from "next/server";
import { getDb } from "@/lib/core/mongodb";
import { checkPublicLimit } from "@/lib/core/public-rate-limit.mjs";

/** Returns the response to send when the request must be refused, else null. */
export async function publicLimitResponse(request, action, { subject, scope } = {}) {
  try {
    const limit = await checkPublicLimit({ db: getDb(), request, action, subject, scope });
    if (limit.allowed) return null;

    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  } catch (error) {
    console.error("Rate limit unavailable:", error);
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503 },
    );
  }
}

/*
 * The body of a limited public POST. An unreadable request still counts towards
 * the limit. Returns { body } or { refused: the response to send }.
 */
export async function readPublicBody(request, action, { scopeByStore = false } = {}) {
  const body = await request.json().catch(() => null);
  const limited = await publicLimitResponse(request, action, {
    scope: scopeByStore ? body?.tenantSlug : undefined,
  });
  if (limited) return { refused: limited };
  if (body === null) return { refused: NextResponse.json({ error: "Invalid request body" }, { status: 400 }) };
  return { body };
}
