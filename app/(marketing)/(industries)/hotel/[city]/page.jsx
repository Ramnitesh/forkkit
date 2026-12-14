import IndustryLandingPage from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { notFound } from "next/navigation";
import { getCity } from "@/lib/marketing/cities";
import {
  buildCityConfig,
  cityMetadata,
  cityJsonLd,
  cityParams,
} from "@/lib/marketing/city-landing";

export const dynamicParams = false;

export function generateStaticParams() {
  return cityParams();
}

export async function generateMetadata({ params }) {
  const { city } = await params;
  return cityMetadata("hotel", city);
}

export default async function HotelCityPage({ params }) {
  const { city } = await params;

  if (!getCity(city)) notFound();

  const config = buildCityConfig("hotel", city);
  if (!config) notFound();

  return (
    <>
      <JsonLd data={cityJsonLd("hotel", city)} />
      <IndustryLandingPage config={config} />
    </>
  );
}
