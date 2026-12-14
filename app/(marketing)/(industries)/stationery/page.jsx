import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("stationery");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/stationery",
});

export default function StationeryPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("stationery")} />
      <IndustryLandingPage config={getIndustryLanding("stationery")} />
    </>
  );
}
