import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getIndustry } from "@/lib/industries";
import { pageMetadata, industryJsonLd } from "@/lib/seo";

const industry = getIndustry("home-decor");

export const metadata = pageMetadata({
  title: industry.seoTitle,
  description: industry.seoDescription,
  path: "/home-decor",
});

export default function HomeDecorPage() {
  return (
    <>
      <JsonLd data={industryJsonLd("home-decor")} />
      <IndustryLandingPage config={getIndustryLanding("home-decor")} />
    </>
  );
}
