import InfoPage from "@/components/landing/info-page";
import { getUseCase } from "@/lib/use-cases";
import { pageMetadata } from "@/lib/seo";

const page = getUseCase("website-builder");

export const metadata = pageMetadata({
  title: page.title,
  description: page.description,
  path: "/website-builder",
});

export default function Page() {
  return <InfoPage page={page} />;
}
