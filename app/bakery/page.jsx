import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";

export const metadata = {
  title: "Bakery Online Ordering & Website | Indocia",
  description:
    "Create a bakery website with cakes, products, online ordering and WhatsApp.",
};

export default function BakeryPage() {
  return <IndustryLandingPage config={getIndustryLanding("bakery")} />;
}
