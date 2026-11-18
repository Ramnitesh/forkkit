import { NextRequest, NextResponse } from "next/server";

const BASE_DOMAIN = "indocia.in";

// Tenant slugs are lowercase letters, digits and dashes. Validating the path
// segment keeps a crafted `/t/<something>` from being turned into an
// arbitrary host when it is spliced into the redirect URL.
const TENANT_SLUG = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

function readSlug(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function middleware(request: NextRequest) {
  const hostname = request.headers.get("host") || "";
  const host = hostname.split(":")[0].toLowerCase();

  const isBaseDomain = host === BASE_DOMAIN || host === `www.${BASE_DOMAIN}`;

  /*
   * `/t/<slug>` is the internal storefront route. On the main domain it is
   * only a fallback, so send the browser to the tenant's canonical subdomain
   * instead of serving the storefront from a path the shared link cannot
   * survive. `/t/<slug>/cart` becomes `<slug>.indocia.in/cart`.
   */
  if (isBaseDomain) {
    const match = request.nextUrl.pathname.match(/^\/t\/([^/]+)(\/.*)?$/);

    if (match) {
      const slug = readSlug(match[1]);

      if (TENANT_SLUG.test(slug)) {
        const url = request.nextUrl.clone();

        url.protocol = "https:";
        url.hostname = `${slug.toLowerCase()}.${BASE_DOMAIN}`;
        url.port = "";
        url.pathname = match[2] || "/";

        return NextResponse.redirect(url, 308);
      }
    }
  }

  if (host.endsWith(`.${BASE_DOMAIN}`)) {
    const subdomain = host.replace(`.${BASE_DOMAIN}`, "");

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
