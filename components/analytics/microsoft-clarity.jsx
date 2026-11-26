"use client";

import Script from "next/script";

/*
 * Mounted only by authenticated business and platform layouts. This records
 * dashboard journeys without loading Clarity on customer storefront pages.
 */
export default function MicrosoftClarity() {
  // This is Clarity's public project identifier, configured per deployment.
  const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;

  if (!projectId) return null;

  const trackingCode =
    '(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",' +
    JSON.stringify(projectId) +
    ");";

  return (
    <Script
      id="microsoft-clarity-platform"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{ __html: trackingCode }}
    />
  );
}
