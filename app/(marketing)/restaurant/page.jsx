import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("restaurant");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/restaurant",
});

export default function RestaurantPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("restaurant")} />
      <IndustryLandingPage config={getIndustryLanding("restaurant")} />
    </>
  );
}
