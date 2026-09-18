import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";

export const metadata = {
  title: "Salon Appointment Booking & Website | Indocia",
  description:
    "Create a salon website with online services, appointment booking, availability and WhatsApp.",
};

export default function SalonPage() {
  return <IndustryLandingPage config={getIndustryLanding("salon")} />;
}
