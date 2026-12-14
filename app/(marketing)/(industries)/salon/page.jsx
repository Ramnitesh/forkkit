import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";
import { getIndustry } from "@/lib/business/industries";
import { pageMetadata, industryJsonLd } from "@/lib/marketing/seo";

const industry = getIndustry("salon");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/salon",
});

export default function SalonPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("salon")} />
      <IndustryLandingPage config={getIndustryLanding("salon")} />
    </>
  );
}
