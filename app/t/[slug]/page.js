import StorefrontPageClient from "@/components/slug/pages/storefront-page-client";
import { getStorefrontData } from "@/lib/storefront/storefront-data";

/*
 * The storefront shell is rendered on the server with the real tenant and
 * catalogue payload, so crawlers (including ones that do not execute JS) get
 * store and product copy in the first HTML response. The client component
 * hydrates from that same payload and only fetches when it has no initial
 * data (e.g. a direct client-side navigation).
 */
export const dynamic = "force-dynamic";

export default async function StorefrontPage({ params }) {
  const { slug } = await params;

  return <StorefrontPageClient initialData={await getStorefrontData(slug)} />;
}
