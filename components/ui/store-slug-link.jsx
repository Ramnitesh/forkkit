"use client";

import { getTenantUrl, openAppRoute } from "@/lib/business/navigation";

/**
 * A store slug rendered as a link that opens the public storefront in a new
 * tab. Used wherever the admin platform or the partner portal displays a
 * slug, so the slug itself is a shortcut to the live store.
 *
 * `getTenantUrl` (not `getTenantOrigin`) matches the existing "View
 * storefront" link in the business dashboard: on the main domain it resolves
 * to the canonical `https://<slug>.indocia.in`, and elsewhere (localhost,
 * previews) it falls back to `/t/<slug>`, which also resolves. Every call
 * site renders this after a client-side fetch, so the host-dependent href is
 * never part of the server-rendered HTML.
 *
 * Renders plain text when there is no slug, preserving the `/-`-style
 * fallbacks the call sites showed before (`fallback={null}` renders nothing).
 */
export default function StoreSlugLink({
  slug,
  prefix = "/",
  fallback = "-",
  className = "",
  newTab = true,
}) {
  if (!slug) {
    return fallback === null ? null : (
      <>
        {prefix}
        {fallback}
      </>
    );
  }

  const handleClick = (event) => {
    event.stopPropagation();

    if (newTab) {
      window.open(getTenantUrl(slug), "_blank");
      return;
    }

    openAppRoute(getTenantUrl(slug));
  };

  return (
    <button
      type="button"
      title={`Open ${prefix}${slug}`}
      onClick={handleClick}
      className={`underline decoration-dotted underline-offset-2 hover:text-indigo-600 hover:decoration-indigo-600 ${className}`.trim()}
    >
      {prefix}
      {slug}
    </button>
  );
}
