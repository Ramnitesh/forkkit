"use client";

import { toast } from "sonner";
import { useEffect } from "react";

/* Checks the storefront name as it is typed. */
export function useSlugCheck({
  t,
  slugCheckSeqRef,
  setSlugAvailable,
  setSlugError,
  setSlugChecking,
  checkStorefrontSlugRef,
}) {
  const checkStorefrontSlug = async ({
    silent = false,
    slug: slugValue = t?.slug,
  } = {}) => {
    const slug = String(slugValue || "").trim();
    const checkId = ++slugCheckSeqRef.current;

    if (!slug) {
      setSlugAvailable(false);
      setSlugError("Storefront name is required");

      if (!silent) {
        toast.error("Storefront name is required");
      }

      return false;
    }

    if (slug.length < 3) {
      setSlugAvailable(false);
      setSlugError("Use at least 3 characters");

      if (!silent) {
        toast.error("Use at least 3 characters");
      }

      return false;
    }

    setSlugChecking(true);
    setSlugError("");

    try {
      const params = new URLSearchParams({
        slug,
        tenantId: t?.id || "",
      });
      const response = await fetch(`/api/check-slug?${params.toString()}`);
      const data = await response.json().catch(() => ({}));

      if (checkId !== slugCheckSeqRef.current) return false;

      const available = response.ok && data.available === true;
      setSlugAvailable(available);
      setSlugError(
        available ? "" : data.error || "Storefront name is not available",
      );

      if (!available) {
        if (!silent) {
          toast.error(data.error || "Storefront name is not available");
        }

        return false;
      }

      if (!silent) {
        toast.success("Storefront name is available");
      }

      return true;
    } catch (error) {
      if (checkId !== slugCheckSeqRef.current) return false;

      setSlugAvailable(false);
      setSlugError("Unable to check storefront name");

      if (!silent) {
        toast.error("Unable to check storefront name");
      }

      return false;
    } finally {
      if (checkId === slugCheckSeqRef.current) {
        setSlugChecking(false);
      }
    }
  };

  checkStorefrontSlugRef.current = checkStorefrontSlug;

  useEffect(() => {
    const slug = String(t?.slug || "").trim();
    slugCheckSeqRef.current += 1;

    setSlugAvailable(null);
    setSlugError("");

    if (!slug) {
      setSlugChecking(false);
      return undefined;
    }

    if (slug.length < 3) {
      setSlugAvailable(false);
      setSlugError("Use at least 3 characters");
      setSlugChecking(false);
      return undefined;
    }

    const timer = setTimeout(() => {
      checkStorefrontSlugRef.current?.({ silent: true, slug });
    }, 350);

    return () => {
      clearTimeout(timer);
      slugCheckSeqRef.current += 1;
    };
  }, [t?.slug]);

  return { checkStorefrontSlug };
}
