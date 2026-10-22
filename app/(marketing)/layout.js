import VisitorTracker from "@/components/analytics/VisitorTracker";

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

      {children}
    </>
  );
}