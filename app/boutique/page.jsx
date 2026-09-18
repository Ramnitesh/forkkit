import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";

export const metadata = {
  title: "Boutique Online Website & Website | Indocia",
  description:
    "Create a boutique website with products, variants, catalogue and WhatsApp enquiries.",
};

export default function BoutiquePage() {
  return <IndustryLandingPage config={getIndustryLanding("boutique")} />;
}
