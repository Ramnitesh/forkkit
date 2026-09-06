"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import ServicesPage from "@/components/slug/pages/services-page";

export default function ServicesRoute() {
  const params = useParams();
  const slug = params?.slug;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;

    async function load() {
      try {
        const response = await fetch(`/api/tenant/${slug}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to load store");
        }

        const json = await response.json();

        setData(json);
      } catch (error) {
        console.error("SERVICES PAGE:", error);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [slug]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-800" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center">
        Store not found.
      </div>
    );
  }

  const businessType = data?.tenant?.businessType || "salon";

  return <ServicesPage data={data} slug={slug} businessType={businessType} />;
}
