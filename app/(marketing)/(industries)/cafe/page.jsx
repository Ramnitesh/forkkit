import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("cafe");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/cafe",
});

export default function CafePage() {
  return (
    <>
      <JsonLd data={industryJsonLd("cafe")} />
      <IndustryLandingPage config={getIndustryLanding("cafe")} />
    </>
  );
}
