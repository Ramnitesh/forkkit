import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("cloud-kitchen");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/cloud-kitchen",
});

export default function CloudKitchenPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("cloud-kitchen")} />
      <IndustryLandingPage config={getIndustryLanding("cloud-kitchen")} />
    </>
  );
}
