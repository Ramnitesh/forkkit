import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("hotel");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/hotel",
});

export default function HotelPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("hotel")} />
      <IndustryLandingPage config={getIndustryLanding("hotel")} />
    </>
  );
}
