import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("boutique");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/boutique",
});

export default function BoutiquePage() {
  return (
    <>
      <JsonLd data={industryJsonLd("boutique")} />
      <IndustryLandingPage config={getIndustryLanding("boutique")} />
    </>
  );
}
