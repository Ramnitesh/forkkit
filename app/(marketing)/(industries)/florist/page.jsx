import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("florist");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/florist",
});

export default function FloristPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("florist")} />
      <IndustryLandingPage config={getIndustryLanding("florist")} />
    </>
  );
}
