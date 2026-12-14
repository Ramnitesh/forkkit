import InfoPage from "@/components/landing/info-page";
import { getUseCase } from "@/lib/marketing/use-cases";
import { pageMetadata } from "@/lib/marketing/seo";

const page = getUseCase("referrals");

export const metadata = pageMetadata({
  title: page.title,
  description: page.description,
  path: "/referrals",
});

export default function Page() {
  return <InfoPage page={page} />;
}
