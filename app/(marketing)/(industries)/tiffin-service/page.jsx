import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("tiffin-service");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/tiffin-service",
});

export default function TiffinServicePage() {
  return (
    <>
      <JsonLd data={industryJsonLd("tiffin-service")} />
      <IndustryLandingPage config={getIndustryLanding("tiffin-service")} />
    </>
  );
}
