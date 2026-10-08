import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("gym");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/gym",
});

export default function GymPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("gym")} />
      <IndustryLandingPage config={getIndustryLanding("gym")} />
    </>
  );
}
