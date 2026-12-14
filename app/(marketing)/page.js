import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { organizationJsonLd, websiteJsonLd, pageMetadata } from "@/lib/marketing/seo";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: "Indocia - Websites & WhatsApp Ordering for Local Businesses",
  description:
    "Build a free website for your bakery, café, restaurant, salon, hotel or local shop. Customers order and book directly - all conversations continue on WhatsApp.",
  path: "/",
});

export default async function Landing() {
  const config = getIndustryLanding("home");

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [organizationJsonLd(), websiteJsonLd()],
        }}
      />
      <IndustryLandingPage config={config} />
    </>
  );
}
