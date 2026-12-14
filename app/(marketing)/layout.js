import VisitorTracker from "@/components/analytics/VisitorTracker";
import brandTheme from "@/lib/storefront/brand-theme";

/* Match the dark website header in the mobile status and bottom bars. */
export const viewport = {
  themeColor: brandTheme.siteHeaderBackground,
  colorScheme: "light",
  viewportFit: "cover",
};

export const metadata = {
  manifest: "/manifest.webmanifest?variant=site",
  other: {
    "apple-mobile-web-app-status-bar-style": "black-translucent",
  },
};

/* =========================================================
   Marketing group layout

   Wraps the public platform pages (home, signup, legal) with the
   anonymous traffic beacon. Renders nothing of its own - the
   tracker is invisible - so existing page designs are untouched.
========================================================= */

export default function MarketingLayout({ children }) {
  return (
    <>
      <VisitorTracker scope="site" />

      <div className="marketing-scope">{children}</div>
    </>
  );
}