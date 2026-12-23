/*
 * Seeds the showcase demo businesses (see seed-showcase-data.js) and points
 * every demo business's WhatsApp at the Indocia support number.
 * Used by lib/seed/seed.js.
 */
import { v4 as uuid } from "uuid";
import { hashPassword } from "../auth/auth.js";
import { SUPPORT_WHATSAPP_NUMBER } from "../core/contact.js";
import { getDefaultIndustrySetup, getIndustryTemplate } from "../business/industry-setup.js";
import { jsonValue } from "./seed-shared.js";
import { SHOWCASE_DEMOS, img } from "./seed-showcase-data.js";

/* Stored in E.164, like numbers entered at signup. */
export const DEMO_WHATSAPP_NUMBER = `+${SUPPORT_WHATSAPP_NUMBER}`;

/* Owner login phones: 8888888891, 8888888892, ... one per showcase demo. */
const showcasePhone = (index) => String(8888888891 + index);

async function insertShowcaseDemo(db, demo, index) {
  const tenantId = uuid();
  const phone = showcasePhone(index);

  await db.query(
    `INSERT INTO tenants (id, slug, name, tagline, logo, banner, "primaryColor", "accentColor", "bgTint", "whatsappNumber", phone, email, address, "businessHours", "deliveryFee", "minOrder", "prepTimeMins", "socialLinks", "seoTitle", "seoDesc", template, industry, "industrySetup")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
    [
      tenantId,
      demo.slug,
      demo.name,
      demo.tagline,
      img(demo.logo, 200),
      img(demo.banner, 1600),
      demo.primaryColor,
      demo.accentColor,
      demo.bgTint,
      DEMO_WHATSAPP_NUMBER,
      phone,
      `hello@${demo.slug}.com`,
      demo.address,
      jsonValue(demo.hours),
      demo.deliveryFee ?? 0,
      demo.minOrder ?? 0,
      demo.prepTimeMins ?? 0,
      jsonValue({ instagram: `https://instagram.com/${demo.slug}`, facebook: "" }),
      `${demo.name} - ${demo.tagline}`,
      demo.seoDesc,
      getIndustryTemplate(demo.industry),
      demo.industry,
      jsonValue(getDefaultIndustrySetup(demo.industry)),
    ],
  );

  let categoryOrder = 1;

  for (const category of demo.categories) {
    const categoryId = uuid();

    await db.query(
      `INSERT INTO categories (id, "tenantId", name, "orderIndex", icon)
       VALUES ($1, $2, $3, $4, $5)`,
      [categoryId, tenantId, category.name, categoryOrder++, category.icon],
    );

    for (const [name, description, price, discountPrice, imageId, badges, diet] of category.items) {
      await db.query(
        `INSERT INTO products (id, "tenantId", "categoryId", name, description, images, price, "discountPrice", rating, badges, available, diet, "allowCakeMessage", variants, addons, "stockQty")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, $11, false, $12, $13, NULL)`,
        [
          uuid(),
          tenantId,
          categoryId,
          name,
          description,
          jsonValue([img(imageId)]),
          price,
          discountPrice,
          4.5,
          jsonValue(badges || []),
          diet || "veg",
          jsonValue([]),
          jsonValue([]),
        ],
      );
    }
  }

  await db.query(
    `INSERT INTO users (id, "tenantId", email, phone, "passwordHash", name, role)
     VALUES ($1, $2, $3, $4, $5, $6, 'owner')
     ON CONFLICT DO NOTHING`,
    [
      uuid(),
      tenantId,
      `owner@${demo.slug}.com`,
      phone,
      hashPassword("password123"),
      `${demo.name} Owner`,
    ],
  );
}

/* Adds the showcase demos that are missing; existing ones are left alone. */
export async function seedShowcaseDemos(db) {
  const { rows } = await db.query("SELECT slug FROM tenants WHERE slug = ANY($1::text[])", [
    SHOWCASE_DEMOS.map((demo) => demo.slug),
  ]);
  const existing = new Set(rows.map((row) => row.slug));

  for (const [index, demo] of SHOWCASE_DEMOS.entries()) {
    if (existing.has(demo.slug)) continue;

    await insertShowcaseDemo(db, demo, index);
  }
}

/*
 * Every seeded demo business shows the Indocia support number as its
 * WhatsApp number (the login phone stays separate). Real tenants are not
 * touched.
 */
export async function syncDemoWhatsapp(db, slugs) {
  await db.query(
    `UPDATE tenants SET "whatsappNumber" = $1 WHERE slug = ANY($2::text[])`,
    [DEMO_WHATSAPP_NUMBER, slugs],
  );
}
