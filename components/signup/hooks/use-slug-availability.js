"use client";

import { useEffect, useRef, useState } from "react";
import { slugify } from "../constants";

/* Whether the chosen business link is free. */
export function useSlugAvailability(value, isHydrated) {
  const [slugChecking, setSlugChecking] = useState(false);
  const [slugAvailable, setSlugAvailable] = useState(null);
  const [slugError, setSlugError] = useState("");

  /* Read at submit time, so a stale render can never pass the check. */
  const slugAvailableRef = useRef(null);
  const slugCheckSeqRef = useRef(0);

  // ============================================================
  // CHECK SLUG AVAILABILITY (DEBOUNCED)
  // Covers typing, "Use business name" and restoring a saved draft.
  // ============================================================

  useEffect(() => {
    if (!isHydrated) return;

    const slug = slugify(value);
    const checkId = ++slugCheckSeqRef.current;

    /* Invalidate the previous result immediately so an outdated "available"
     * can never be submitted while the new slug is being checked. */
    slugAvailableRef.current = null;
    setSlugAvailable(null);
    setSlugError("");

    if (!slug) {
      setSlugChecking(false);
      return;
    }

    if (slug.length < 3) {
      slugAvailableRef.current = false;
      setSlugAvailable(false);
      setSlugError("Use at least 3 characters");
      setSlugChecking(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSlugChecking(true);

      try {
        const res = await fetch(
          `/api/check-slug?slug=${encodeURIComponent(slug)}`,
        );

        const data = await res.json();

        if (checkId !== slugCheckSeqRef.current) return;

        if (!res.ok) {
          slugAvailableRef.current = false;
          setSlugAvailable(false);
          setSlugError(data.error || "Unable to check slug");

          return;
        }

        slugAvailableRef.current = data.available;
        setSlugAvailable(data.available);
        setSlugError(data.error || "");
      } catch (error) {
        if (checkId !== slugCheckSeqRef.current) return;

        console.error("Slug check error:", error);
        slugAvailableRef.current = false;
        setSlugAvailable(false);
        setSlugError("Unable to check business name");
      } finally {
        if (checkId === slugCheckSeqRef.current) {
          setSlugChecking(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [value, isHydrated]);

  return { slugChecking, slugAvailable, slugError, slugAvailableRef };
}
