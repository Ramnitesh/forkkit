import { NextRequest, NextResponse } from "next/server";

export function middleware(request: any) {
  const hostname = request.headers.get("host") || "";
  const host = hostname.split(":")[0];

  const baseDomain = "indocia.in";

  if (host.endsWith(`.${baseDomain}`)) {
    const subdomain = host.replace(`.${baseDomain}`, "");

    if (subdomain && subdomain !== "www") {
      const pathname = request.nextUrl.pathname;

      // These must stay at the tenant subdomain root.
      const isPwaResource =
        pathname === "/manifest.webmanifest" ||
        pathname === "/sw.js" ||
        pathname === "/icon" ||
        pathname === "/icon-192" ||
        pathname === "/icon-512";

      if (isPwaResource) {
        return NextResponse.next();
      }

      const url = request.nextUrl.clone();

      url.pathname = `/t/${subdomain}${pathname}`;

      return NextResponse.rewrite(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
