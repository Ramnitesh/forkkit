import { redirect } from "next/navigation";

/**
 * The storefront plan moved onto the Features page — it is shown there as
 * the first "feature" card (Storefront Pro) alongside the paid add-on
 * modules, so the business manages everything in one place. This route stays
 * alive only so old bookmarks and stale links land on the right page.
 * Plan purchasing still lives at /business/subscription/checkout.
 */
export default function SubscriptionPage() {
  redirect("/business/features");
}