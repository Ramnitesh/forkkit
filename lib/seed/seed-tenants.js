/*
 * The demo businesses and the platform admin.
 * Used by lib/seed/seed.js.
 */
import { v4 as uuid } from "uuid";
import { hashPassword } from "../auth/auth.js";
import { getDefaultIndustrySetup } from "../business/industry-setup.js";
import { jsonValue } from "./seed-shared.js";

export function demoTenants({ bakeryId, cafeId, retailId, hotelId }) {
  const tenants = [
    {
      id: bakeryId,
      slug: "royalbakery",
      name: "Royal Bakery",
      tagline: "Handcrafted cakes & pastries, baked fresh daily",
      logo: "https://images.unsplash.com/photo-1587244141541-6b3e5b8b0ba1?w=200",
      banner:
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=1600&q=80",
      primaryColor: "#a0522d",
      accentColor: "#d4a373",
      bgTint: "#fdf6ec",
      whatsappNumber: "8888888881",
      phone: "8888888881",
      email: "hello@royalbakery.com",
      address: "221 Baker Street, Downtown",
      businessHours: { open: "09:00", close: "21:00", days: "Mon-Sun" },
      deliveryFee: 5,
      minOrder: 15,
      prepTimeMins: 60,
      socialLinks: {
        instagram: "https://instagram.com/royalbakery",
        facebook: "",
      },
      seoTitle: "Royal Bakery - Fresh cakes & pastries",
      seoDesc:
        "Order handcrafted cakes, pastries and breads online. Fast delivery.",
      template: "bakery",
      industry: "bakery",
      industrySetup: getDefaultIndustrySetup("bakery"),
    },
    {
      id: cafeId,
      slug: "sunrisecafe",
      name: "Sunrise Café",
      tagline: "Brewed with love, served with a smile",
      logo: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=200",
      banner:
        "https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=1600&q=80",
      primaryColor: "#0f766e",
      accentColor: "#facc15",
      bgTint: "#f0fdfa",
      whatsappNumber: "8888888882",
      phone: "8888888882",
      email: "hi@sunrisecafe.com",
      address: "88 Morning Ave, Old Town",
      businessHours: { open: "07:00", close: "20:00", days: "Mon-Sun" },
      deliveryFee: 3,
      minOrder: 10,
      prepTimeMins: 25,
      socialLinks: {
        instagram: "https://instagram.com/sunrisecafe",
        facebook: "",
      },
      seoTitle: "Sunrise Café - Coffee & breakfast",
      seoDesc: "Order coffee, breakfast and light bites from Sunrise Café.",
      template: "cafe",
      industry: "cafe",
      industrySetup: getDefaultIndustrySetup("cafe"),
    },
    {
      id: retailId,
      slug: "modernmart",
      name: "ModernMart",
      tagline: "Everyday essentials, curated with care",
      logo: "https://images.unsplash.com/photo-1512436991641-6745cdb1723f?w=200",
      banner: "https://images.unsplash.com/photo-1501127122-f385ca6ddd9d?w=1600&q=80",
      primaryColor: "#1f2937",
      accentColor: "#10b981",
      bgTint: "#f9fafb",
      whatsappNumber: "8888888889",
      phone: "8888888889",
      email: "hello@modernmart.com",
      address: "101 Market St, Downtown",
      businessHours: { open: "09:00", close: "21:00", days: "Mon-Sun" },
      deliveryFee: 2,
      minOrder: 20,
      prepTimeMins: 15,
      socialLinks: {
        instagram: "https://instagram.com/modernmart",
        facebook: "",
      },
      seoTitle: "ModernMart - Everyday essentials",
      seoDesc: "Shop everyday essentials from ModernMart.",
      template: "retail",
      industry: "retail",
      industrySetup: getDefaultIndustrySetup("retail"),
    },
    {
      id: hotelId,
      slug: "grandstay",
      name: "GrandStay",
      tagline: "Comfortable stays in the heart of the city",
      logo: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=200",
      banner: "https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1600&q=80",
      primaryColor: "#0f172a",
      accentColor: "#f59e0b",
      bgTint: "#f1f5f9",
      whatsappNumber: "8888888885",
      phone: "8888888885",
      email: "hello@grandstay.com",
      address: "55 Boulevard Rd, City Center",
      businessHours: { open: "00:00", close: "23:59", days: "Mon-Sun" },
      deliveryFee: 0,
      minOrder: 0,
      prepTimeMins: 0,
      socialLinks: {
        instagram: "https://instagram.com/grandstay",
        facebook: "",
      },
      seoTitle: "GrandStay - Comfortable stays",
      seoDesc: "Book comfortable rooms and suites at GrandStay.",
      template: "hotel",
      industry: "hotel",
      industrySetup: getDefaultIndustrySetup("hotel"),
    },
  ];

  return tenants;
}

export async function createPlatformAdmin(db) {
  await db.query(
    `
      INSERT INTO users (
  id,
  "tenantId",
  email,
  "passwordHash",
  name,
  role
      )
      VALUES (
  $1,
  NULL,
  $2,
  $3,
  $4,
  'admin'
      )
    `,
    [
      uuid(),
      "admin@indocia.in",
      hashPassword("password123"),
      "Indocia Admin",
    ],
  );
}

/* Inserts the demo businesses that are missing and returns their ids. */
export async function insertDemoTenants(db, tenants, existingSlugs) {
  const newTenantIds = new Set();

  for (const tenant of tenants) {
    if (existingSlugs.has(tenant.slug)) continue;

    newTenantIds.add(tenant.id);

    await db.query(
      `INSERT INTO tenants (id, slug, name, tagline, logo, banner, "primaryColor", "accentColor", "bgTint", "whatsappNumber", phone, email, address, "businessHours", "deliveryFee", "minOrder", "prepTimeMins", "socialLinks", "seoTitle", "seoDesc", template, industry, "industrySetup")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
      [
        tenant.id,
        tenant.slug,
        tenant.name,
        tenant.tagline,
        tenant.logo,
        tenant.banner,
        tenant.primaryColor,
        tenant.accentColor,
        tenant.bgTint,
        tenant.whatsappNumber,
        tenant.phone,
        tenant.email,
        tenant.address,
        jsonValue(tenant.businessHours),
        tenant.deliveryFee ?? 0,
        tenant.minOrder ?? 0,
        tenant.prepTimeMins ?? 0,
        jsonValue(tenant.socialLinks),
        tenant.seoTitle,
        tenant.seoDesc,
        tenant.template,
        tenant.industry || null,
        jsonValue(tenant.industrySetup),
      ],
    );
  }

  return newTenantIds;
}
