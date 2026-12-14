import ProductDetail from "@/components/slug/pages/product-page-client";
import { getStorefrontProduct } from "@/lib/storefront/storefront-data";

/*
 * Server-renders the product payload so product name, description, price and
 * store context are present in the initial HTML. The existing client detail
 * view hydrates from it and handles variants, cart and related UI.
 */
export const dynamic = "force-dynamic";

export default async function ProductPage({ params }) {
  const { slug, id } = await params;

  return (
    <ProductDetail initialData={await getStorefrontProduct(slug, id)} />
  );
}
