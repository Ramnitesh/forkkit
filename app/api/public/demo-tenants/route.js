import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { publicJson } from "@/api/_lib/helpers";
import { getDemoSlugs } from "@/lib/storefront/demo-fallbacks";

/** GET /api/public/demo-tenants - demo storefronts for the landing page. */
export async function GET(request) {
  const db = getDb();

  await ensureSchema();

  const { searchParams } = new URL(request.url);
  const industry = searchParams.get("industry");

  // Same per-industry lists the landing page falls back on: home gets every
  // demo, bakery/cafe/restaurant/salon get only their own category, and the
  // rest keep the mixed default set.
  const slugs = getDemoSlugs(industry);

  const { rows: tenants } = await db.query(
    `
    SELECT
      slug,
      name,
      tagline,
      logo,
      banner
    FROM tenants
    WHERE slug = ANY($1::text[])
    ORDER BY array_position($1::text[], slug)
  `,
    [slugs],
  );

  return publicJson(
    {
      tenants,
    },
    60,
  );
}
