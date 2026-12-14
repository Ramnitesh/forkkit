import { NextResponse } from "next/server";

export function GET(request) {
  const countryCode = String(
    request.headers.get("x-vercel-ip-country") ||
      request.headers.get("cf-ipcountry") ||
      "",
  )
    .trim()
    .toUpperCase();

  return NextResponse.json({
    countryCode: /^[A-Z]{2}$/.test(countryCode) ? countryCode : null,
  });
}
