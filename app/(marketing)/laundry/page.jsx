import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("laundry");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/laundry",
});

export default function LaundryPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("laundry")} />
      <IndustryLandingPage config={getIndustryLanding("laundry")} />
    </>
  );
}
