import { getTenantIconImageUrl } from "@/lib/business/tenant-icon-image";
import { getPublicTenant } from "@/lib/storefront/storefront-data";
import { tenantIconResponse } from "@/lib/storefront/tenant-icon-response";
import { getReadableColor } from "@/lib/utils";

/* Browser-tab icon: the store icon with slightly rounded corners. */
export async function GET(_request, { params }) {
  const { slug } = await params;

  let tenant = null;

  try {
    tenant = await getPublicTenant(slug);
  } catch (error) {
    console.error("Tenant tab icon error:", error);
  }

  const primaryColor = tenant?.primaryColor || "#111827";
  const name = tenant?.name || slug || "I";

  return tenantIconResponse({
    logo: getTenantIconImageUrl(tenant?.logo || "", 180),
    primaryColor,
    letter: name.charAt(0).toUpperCase(),
    textColor: getReadableColor(primaryColor),
    rounded: true,
  });
}
