import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("gift-shop");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/gift-shop",
});

export default function GiftShopPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("gift-shop")} />
      <IndustryLandingPage config={getIndustryLanding("gift-shop")} />
    </>
  );
}
