import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("spa");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/spa",
});

export default function SpaPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("spa")} />
      <IndustryLandingPage config={getIndustryLanding("spa")} />
    </>
  );
}
