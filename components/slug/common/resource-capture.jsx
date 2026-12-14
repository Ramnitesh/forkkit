"use client";

import { useEffect } from "react";
import { captureResourceLink } from "@/lib/storefront/resource-link";

/*
 * Remembers the table or room from a `?resource=` link. Mounted in the tenant
 * layout so the link works wherever it lands. Renders nothing.
 */
export default function ResourceCapture({ slug }) {
  useEffect(() => {
    captureResourceLink(slug, window.location.search);
  }, [slug]);

  return null;
}
