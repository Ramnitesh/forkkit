import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("ice-cream");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/ice-cream",
});

export default function IceCreamPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("ice-cream")} />
      <IndustryLandingPage config={getIndustryLanding("ice-cream")} />
    </>
  );
}
