import InfoPage from "@/components/landing/info-page";
import { getUseCase } from "@/lib/use-cases";
import { pageMetadata } from "@/lib/seo";

const page = getUseCase("features");

export const metadata = pageMetadata({
  title: page.title,
  description: page.description,
  path: "/features",
});

export default function Page() {
  return <InfoPage page={page} />;
}
