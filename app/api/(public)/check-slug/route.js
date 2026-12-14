import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { checkSlug } from "@/api/_lib/slug";

export async function GET(request) {
  const db = getDb();

  await ensureSchema();

  const { searchParams } = new URL(request.url);

  const slug = searchParams.get("slug") || "";
  const currentTenantId = searchParams.get("tenantId") || null;

  try {
    const result = await checkSlug(db, slug, currentTenantId);

    return json(result);
  } catch (error) {
    console.error("Slug check error:", error);

    return err("Unable to check storefront name", 500);
  }
}