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
  return cityMetadata("medical-shop", city);
}

export default async function MedicalShopCityPage({ params }) {
  const { city } = await params;

  if (!getCity(city)) notFound();

  const config = buildCityConfig("medical-shop", city);
  if (!config) notFound();

  return (
    <>
      <JsonLd data={cityJsonLd("medical-shop", city)} />
      <IndustryLandingPage config={config} />
    </>
  );
}
