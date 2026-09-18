import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";

export const metadata = {
  title: "Restaurant Online Ordering & Website | Indocia",
  description:
    "Create a restaurant website with digital menu, WhatsApp ordering and table booking.",
};

export default function RestaurantPage() {
  return <IndustryLandingPage config={getIndustryLanding("restaurant")} />;
}
