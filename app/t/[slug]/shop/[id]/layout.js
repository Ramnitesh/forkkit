import { cache } from "react";

import JsonLd from "@/components/seo/json-ld";
import {
  getProductSeoRow,
  productSeoJsonLd,
  productSeoMetadata,
} from "@/lib/marketing/product-seo";

const loadProduct = cache(getProductSeoRow);

export async function generateMetadata({ params }) {
  const { slug, id } = await params;

  return productSeoMetadata(await loadProduct(slug, id));
}

export default async function ProductSeoLayout({ children, params }) {
  const { slug, id } = await params;
  const structuredData = productSeoJsonLd(await loadProduct(slug, id));

  return (
    <>
      {structuredData && <JsonLd data={structuredData} />}
      {children}
    </>
  );
}
