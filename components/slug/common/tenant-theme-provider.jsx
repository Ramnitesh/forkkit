"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { THEME_PREVIEW_MESSAGE, THEME_PREVIEW_PARAM } from "@/lib/storefront/theme-preview";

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
 * brand colours set.
 */
const FALLBACK_THEME = {
  primary: "#111827",
  accent: "#111827",
  tint: "#f9fafb",
  draft: null,
  template: null,
  industry: null,
  storefrontPro: false,
  bookingsEnabled: false,
};

function hexToHsl(color, fallback) {
  const value = String(color || "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return fallback;

  const channels = [0, 2, 4].map((offset) =>
    parseInt(value.slice(offset, offset + 2), 16) / 255,
  );
  const max = Math.max(...channels);
  const min = Math.min(...channels);
  const lightness = (max + min) / 2;
  const delta = max - min;
  let hue = 0;
  let saturation = 0;

  if (delta) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === channels[0]) hue = ((channels[1] - channels[2]) / delta) % 6;
    else if (max === channels[1]) hue = (channels[2] - channels[0]) / delta + 2;
    else hue = (channels[0] - channels[1]) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  return `${hue.toFixed(1)} ${(saturation * 100).toFixed(1)}% ${(lightness * 100).toFixed(1)}%`;
}

export function TenantThemeProvider({
  primary,
  accent,
  tint,
  template,
  industry,
  storefrontPro,
  bookingsEnabled,
  children,
}) {
  /*
   * Unsaved theme values pushed by the dashboard's Theme Settings preview.
   * Only honoured when this page is the preview iframe (`?themePreview=1`,
   * framed by the same origin), and never persisted, so the published
   * storefront is untouched.
   */
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (window.parent === window) return undefined;
    if (new URLSearchParams(window.location.search).get(THEME_PREVIEW_PARAM) !== "1") {
      return undefined;
    }

    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== THEME_PREVIEW_MESSAGE) return;
      setDraft(event.data.theme || null);
    };

    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: `${THEME_PREVIEW_MESSAGE}:ready` }, window.location.origin);

    return () => window.removeEventListener("message", onMessage);
  }, []);

  const value = useMemo(
    () => ({
      primary: draft?.primary || primary || FALLBACK_THEME.primary,
      accent: draft?.accent || accent || FALLBACK_THEME.accent,
      draft,
      tint: tint || FALLBACK_THEME.tint,
      template: template || FALLBACK_THEME.template,
      industry: industry || FALLBACK_THEME.industry,
      storefrontPro: storefrontPro === true,
      bookingsEnabled: bookingsEnabled === true,
    }),
    [
      draft,
      primary,
      accent,
      tint,
      template,
      industry,
      storefrontPro,
      bookingsEnabled,
    ],
  );

  const storefrontVars = {
    "--storefront-primary": value.primary,
    "--storefront-accent": value.accent,
    "--primary": hexToHsl(value.primary, "222.2 47.4% 11.2%"),
    "--primary-foreground": "0 0% 100%",
    "--ring": hexToHsl(value.primary, "222.2 47.4% 11.2%"),
    "--brand-1": hexToHsl(value.primary, "222.2 47.4% 11.2%"),
    "--brand-2": hexToHsl(value.accent, "222.2 47.4% 11.2%"),
    "--brand-gradient": value.primary,
  };

  return (
    <TenantThemeContext.Provider value={value}>
      <div data-storefront-theme="true" style={storefrontVars}>
        {children}
      </div>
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
