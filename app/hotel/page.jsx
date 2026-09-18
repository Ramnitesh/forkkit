import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";

export const metadata = {
  title: "Hotel Room Booking & Website | Indocia",
  description:
    "Create a hotel website with rooms, availability, booking information and WhatsApp.",
};

export default function HotelPage() {
  return <IndustryLandingPage config={getIndustryLanding("hotel")} />;
}
