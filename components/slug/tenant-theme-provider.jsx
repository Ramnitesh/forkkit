"use client";

import { createContext, useContext, useMemo } from "react";

/*
 * Tenant brand theme, resolved from the URL slug.
 *
 * The tenant layout is a server component that has already fetched the
 * tenant (it needs it for metadata and JSON-LD), so it passes the four
 * colour fields down here, plus the two identity fields the UI gates on:
 * `template` and `industry`. That means a themed page needs no extra client
 * fetch and no flash of the wrong colours -- they arrive with the HTML.
 *
 * Only the fields the UI actually reads are handed over, not the whole
 * tenant row (which also carries socialLinks, businessHours and friends),
 * to keep the RSC payload small on every tenant route. `industry` matters
 * because several industries share one template (boutique, florist and
 * stationery are all retail layouts), so a capability check has to see the
 * real business type rather than the layout slug alone.
 */

const TenantThemeContext = createContext(null);

/*
 * Neutral fallbacks for when the tenant lookup failed or the store has no
 * brand colours set. #111827 matches the themeColor the tenant layout falls
 * back to when metadata resolution fails.
 */
const FALLBACK_THEME = {
  primary: "#111827",
  accent: "#111827",
  tint: "#f9fafb",
  template: null,
  industry: null,
  storefrontPro: false,
};

export function TenantThemeProvider({
  primary,
  accent,
  tint,
  template,
  industry,
  storefrontPro,
  children,
}) {
  const value = useMemo(
    () => ({
      primary: primary || FALLBACK_THEME.primary,
      accent: accent || FALLBACK_THEME.accent,
      tint: tint || FALLBACK_THEME.tint,
      template: template || FALLBACK_THEME.template,
      industry: industry || FALLBACK_THEME.industry,
      storefrontPro: storefrontPro === true,
    }),
    [primary, accent, tint, template, industry, storefrontPro],
  );

  return (
    <TenantThemeContext.Provider value={value}>
      {children}
    </TenantThemeContext.Provider>
  );
}

/*
 * Safe to call from any component: components rendered outside the tenant
 * layout (the platform and business dashboards, the marketing pages) get the
 * neutral fallback rather than throwing.
 */
export function useTenantTheme() {
  return useContext(TenantThemeContext) || FALLBACK_THEME;
}
