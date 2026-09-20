import { getDb, ensureSchema } from "@/lib/mongodb";

import { publicJson } from "@/api/_lib/helpers";

/** GET /api/public/demo-tenants — demo storefronts for the landing page. */
export async function GET(request) {
  const db = getDb();

  await ensureSchema();

  const { searchParams } = new URL(request.url);
  const industry = searchParams.get("industry");

  const industryTemplates = {
    general: [
      "sunrisecafe",
      "royalbakery",
      "whatacut",
      "rootzunisexsalon",
      "classic",
    ],

    restaurant: ["sunrisecafe"],

    bakery: ["royalbakery"],

    salon: ["whatacut", "rootzunisexsalon", "classic", "wannacut"],

    hotel: [],
    boutique: [],
    tiffin: [],
    florist: [],
    cafe: ["sunrisecafe"],
  };

  const templates = industry ? industryTemplates[industry] : [];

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
    ORDER BY slug
  `,
    [templates],
  );

  return publicJson(
    {
      tenants,
    },
    60,
  );
}