import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("coworking");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/coworking",
});

export default function CoworkingPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("coworking")} />
      <IndustryLandingPage config={getIndustryLanding("coworking")} />
    </>
  );
}
