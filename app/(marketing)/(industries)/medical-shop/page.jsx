import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("medical-shop");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/medical-shop",
});

export default function MedicalShopPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("medical-shop")} />
      <IndustryLandingPage config={getIndustryLanding("medical-shop")} />
    </>
  );
}
