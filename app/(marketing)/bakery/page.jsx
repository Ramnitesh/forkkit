import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("bakery");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/bakery",
});

export default function BakeryPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("bakery")} />
      <IndustryLandingPage config={getIndustryLanding("bakery")} />
    </>
  );
}
