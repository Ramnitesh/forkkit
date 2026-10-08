import InfoPage from "@/components/landing/info-page";
import { getUseCase } from "@/lib/use-cases";
import { pageMetadata } from "@/lib/seo";

const page = getUseCase("pricing");

export const metadata = pageMetadata({
  title: page.title,
  description: page.description,
  path: "/pricing",
});

export default function Page() {
  return <InfoPage page={page} />;
}
