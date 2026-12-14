import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("local-shop");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/local-shop",
});

export default function LocalShopPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("local-shop")} />
      <IndustryLandingPage config={getIndustryLanding("local-shop")} />
    </>
  );
}
