import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("pet-grooming");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/pet-grooming",
});

export default function PetGroomingPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("pet-grooming")} />
      <IndustryLandingPage config={getIndustryLanding("pet-grooming")} />
    </>
  );
}
