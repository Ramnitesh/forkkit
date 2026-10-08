import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("guest-house");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/guest-house",
});

export default function GuestHousePage() {
  return (
    <>
      <JsonLd data={industryJsonLd("guest-house")} />
      <IndustryLandingPage config={getIndustryLanding("guest-house")} />
    </>
  );
}
