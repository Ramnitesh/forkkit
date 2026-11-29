import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import FeaturedLinks from "@/components/seo/featured-links";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { loadProductIndex, loadStoreIndex } from "@/lib/seo-directory";
import {
  absoluteUrl,
  organizationJsonLd,
  websiteJsonLd,
  pageMetadata,
} from "@/lib/seo";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: "Indocia - Websites & WhatsApp Ordering for Local Businesses",
  description:
    "Build a free website for your bakery, café, restaurant, salon, hotel or local shop. Customers order and book directly - all conversations continue on WhatsApp.",
  path: "/",
});

export default async function Landing() {
  const config = getIndustryLanding("home");
  const [stores, products] = await Promise.all([
    loadStoreIndex(),
    loadProductIndex(),
  ]);

  const featuredItems = [
    ...stores.map((store) => ({
      name: store.name,
      url: absoluteUrl(`/stores/${store.slug}`),
    })),
    ...products.slice(0, 12).map((product) => ({
      name: product.name,
      url: absoluteUrl(`/products/${encodeURIComponent(product.slug)}`),
    })),
  ];

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            organizationJsonLd(),
            websiteJsonLd(),
            {
              "@type": "ItemList",
              numberOfItems: featuredItems.length,
              itemListElement: featuredItems.map((item, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: item.name,
                url: item.url,
              })),
            },
          ],
        }}
      />
      <IndustryLandingPage
        config={config}
        beforeFooter={
          <FeaturedLinks
            stores={stores.slice(0, 4)}
            products={products.slice(0, 8)}
          />
        }
      />
    </>
  );
}
