"use client";
import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";

export default function Landing() {
  return <IndustryLandingPage config={getIndustryLanding("home")} />;
}
