import "dotenv/config";
import { getDb, ensureSchema } from "./mongodb.js";
import { hashPassword } from "./auth.js";
import { buildStarter } from "./templates.js";
import { isServiceTemplate } from "./product-types.js";
import { v4 as uuid } from "uuid";

const jsonValue = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "object") return JSON.stringify(value);
  return value;
};

async function insertTenantRow(db, tenant) {
  await db.query(
    `INSERT INTO tenants (id, slug, name, tagline, logo, banner, "primaryColor", "accentColor", "bgTint", "whatsappNumber", phone, email, address, "businessHours", "deliveryFee", "minOrder", "prepTimeMins", "socialLinks", "seoTitle", "seoDesc", template)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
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
      tenant.deliveryFee,
      tenant.minOrder,
      tenant.prepTimeMins,
      jsonValue(tenant.socialLinks),
      tenant.seoTitle,
      tenant.seoDesc,
      tenant.template,
    ],
  );
}

/**
 * Insert the starter categories + products a signup for `template` would
 * create, so a freshly seeded demo store looks like a real one.
 */
async function insertStarterCatalog(db, tenant, template) {
  const starter = buildStarter(template);
  const categoryIds = {};

  for (let i = 0; i < starter.categories.length; i++) {
    const category = starter.categories[i];
    const id = uuid();

    await db.query(
      `INSERT INTO categories (id, "tenantId", name, "orderIndex", icon)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, tenant.id, category.name, i + 1, category.icon],
    );

    categoryIds[category.name] = id;
  }

  const service = isServiceTemplate(template);

  for (const product of starter.products) {
    await db.query(
      `INSERT INTO products (id, "tenantId", "categoryId", name, description, images, price, "discountPrice", rating, badges, available, diet, "allowCakeMessage", variants, addons)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        uuid(),
        tenant.id,
        categoryIds[product.cat],
        product.name,
        product.description,
        jsonValue(product.images),
        product.price,
        product.discountPrice || null,
        product.rating || null,
        jsonValue(product.badges || []),
        true,
        service ? "all" : "veg",
        false,
        jsonValue(
          (product.variants || []).map((variant) => ({
            id: uuid(),
            ...variant,
          })),
        ),
        jsonValue(
          (product.addons || []).map((addon) => ({ id: uuid(), ...addon })),
        ),
      ],
    );
  }
}

let seeding = null;
export async function seedIfEmpty() {
  if (seeding) return seeding;
  seeding = (async () => {
    const db = getDb();
    await ensureSchema();

    /* =========================================================
    ENSURE PLATFORM ADMIN EXISTS
    ========================================================= */

    const adminEmail = "admin@indocia.in";

    const { rows: existingAdmin } = await db.query(
      `
    SELECT id
    FROM users
    WHERE email = $1
    LIMIT 1
  `,
      [adminEmail],
    );

    /* =========================================================
   DEMO DATA SEED GUARD — checked per slug so an environment
   that already has the bakery/cafe still gets the salon demos
   added on the next run, and vice versa.
========================================================= */

    const DEMO_SLUGS = [
      "royalbakery",
      "sunrisecafe",
      "whatacut",
      "rootzunisexsalon",
      "classic",
    ];

    const { rows: existingDemoRows } = await db.query(
      `SELECT slug FROM tenants WHERE slug = ANY($1::text[])`,
      [DEMO_SLUGS],
    );

    const haveDemo = new Set(existingDemoRows.map((row) => row.slug));
    const missingDemos = DEMO_SLUGS.filter((slug) => !haveDemo.has(slug));

    if (!missingDemos.length && existingAdmin.length) {
      return {
        seeded: false,
        message: "Admin data and Demo data already seeded",
      };
    }

    const want = (slug) => missingDemos.includes(slug);

    const bakeryId = uuid();
    const cafeId = uuid();

    const tenants = [
      {
        id: bakeryId,
        slug: "royalbakery",
        name: "Royal Bakery",
        tagline: "Handcrafted cakes & pastries, baked fresh daily",
        logo:
          "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=512&q=80&fm=jpg",
        banner:
          "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=1600&q=80",
        primaryColor: "#a0522d",
        accentColor: "#d4a373",
        bgTint: "#fdf6ec",
        whatsappNumber: "15551234567",
        phone: "+1 555 123 4567",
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
        whatsappNumber: "15559876543",
        phone: "+1 555 987 6543",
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
      },
    ];

    const salonTenants = [
      {
        id: uuid(),
        slug: "whatacut",
        name: "What a Cut",
        tagline: "Salon & grooming on WhatsApp",
        logo: "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=200",
        banner:
          "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=1600&q=80",
        primaryColor: "#7e22ce",
        accentColor: "#e9d5ff",
        bgTint: "#faf5ff",
        whatsappNumber: "9198765000001",
        phone: "+91 98765 00001",
        email: "hello@whatacut.in",
        address: "12 Link Road, Bandra West, Mumbai",
        businessHours: { open: "10:00", close: "20:00", days: "Tue-Sun" },
        deliveryFee: 0,
        minOrder: 0,
        prepTimeMins: 30,
        socialLinks: {
          instagram: "https://instagram.com/whatacut",
          facebook: "",
        },
        seoTitle: "What a Cut - Salon & grooming on WhatsApp",
        seoDesc:
          "Book haircuts, grooming and beauty appointments on WhatsApp.",
        template: "salon",
      },
      {
        id: uuid(),
        slug: "rootzunisexsalon",
        name: "Rootz Unisex Salon",
        tagline: "Hair & beauty appointments",
        logo: "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=200",
        banner:
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=1600&q=80",
        primaryColor: "#9333ea",
        accentColor: "#f3e8ff",
        bgTint: "#fdfaff",
        whatsappNumber: "9198765000002",
        phone: "+91 98765 00002",
        email: "hello@rootzunisexsalon.in",
        address: "45 FC Road, Shivajinagar, Pune",
        businessHours: { open: "09:30", close: "20:30", days: "Mon-Sat" },
        deliveryFee: 0,
        minOrder: 0,
        prepTimeMins: 30,
        socialLinks: {
          instagram: "https://instagram.com/rootzunisexsalon",
          facebook: "",
        },
        seoTitle: "Rootz Unisex Salon - Hair & beauty appointments",
        seoDesc:
          "Book haircuts, facials and beauty appointments on WhatsApp.",
        template: "salon",
      },
      {
        id: uuid(),
        slug: "classic",
        name: "Classic Salon",
        tagline: "Walk-ins & bookings made easy",
        logo: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=200",
        banner:
          "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=1600&q=80",
        primaryColor: "#6d28d9",
        accentColor: "#ede9fe",
        bgTint: "#faf9ff",
        whatsappNumber: "9198765000003",
        phone: "+91 98765 00003",
        email: "hello@classicsalon.in",
        address: "3 MG Road, Bengaluru",
        businessHours: { open: "10:00", close: "21:00", days: "Tue-Sun" },
        deliveryFee: 0,
        minOrder: 0,
        prepTimeMins: 30,
        socialLinks: {
          instagram: "https://instagram.com/classicsalon",
          facebook: "",
        },
        seoTitle: "Classic Salon - Walk-ins & bookings made easy",
        seoDesc: "Salon services and appointment booking on WhatsApp.",
        template: "salon",
      },
    ];

    await db.query("BEGIN");
    try {
      if (!existingAdmin.length) {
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

      if (missingDemos.length) {
        for (const tenant of [...tenants, ...salonTenants]) {
          if (!want(tenant.slug)) continue;
          await insertTenantRow(db, tenant);
        }

        const demoSlugByTenantId = {
          [bakeryId]: "royalbakery",
          [cafeId]: "sunrisecafe",
        };

        const cats = [
          {
            id: uuid(),
            tenantId: bakeryId,
            name: "Cakes",
            order: 1,
            icon: "🎂",
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            name: "Pastries",
            order: 2,
            icon: "🥐",
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            name: "Breads",
            order: 3,
            icon: "🍞",
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            name: "Cookies",
            order: 4,
            icon: "🍪",
          },
          {
            id: uuid(),
            tenantId: cafeId,
            name: "Coffee",
            order: 1,
            icon: "☕",
          },
          {
            id: uuid(),
            tenantId: cafeId,
            name: "Breakfast",
            order: 2,
            icon: "🍳",
          },
          {
            id: uuid(),
            tenantId: cafeId,
            name: "Sandwiches",
            order: 3,
            icon: "🥪",
          },
          {
            id: uuid(),
            tenantId: cafeId,
            name: "Drinks",
            order: 4,
            icon: "🧋",
          },
        ];

        for (const category of cats) {
          if (!want(demoSlugByTenantId[category.tenantId])) continue;
          await db.query(
            `INSERT INTO categories (id, "tenantId", name, "orderIndex", icon)
           VALUES ($1, $2, $3, $4, $5)`,
            [
              category.id,
              category.tenantId,
              category.name,
              category.order,
              category.icon,
            ],
          );
        }

        const catByName = (tid, name) =>
          cats.find((c) => c.tenantId === tid && c.name === name).id;

        const products = [
          {
            id: uuid(),
            tenantId: bakeryId,
            categoryId: catByName(bakeryId, "Cakes"),
            name: "Classic Chocolate Cake",
            description: "Rich Belgian chocolate layers with silky ganache.",
            images: [
              "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800",
              "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=800",
            ],
            price: 32,
            discountPrice: 28,
            rating: 4.8,
            badges: ["Bestseller"],
            available: true,
            diet: "veg",
            allowCakeMessage: true,
            variants: [
              {
                id: uuid(),
                name: "Size",
                options: [
                  { label: "0.5 kg", priceDelta: 0 },
                  { label: "1 kg", priceDelta: 15 },
                  { label: "2 kg", priceDelta: 35 },
                ],
              },
            ],
            addons: [
              { id: uuid(), name: "Candles", price: 2 },
              { id: uuid(), name: "Gift Wrap", price: 4 },
            ],
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            categoryId: catByName(bakeryId, "Cakes"),
            name: "Red Velvet Delight",
            description: "Moist red velvet with cream cheese frosting.",
            images: [
              "https://images.unsplash.com/photo-1586788680434-30d324b2d46f?w=800",
            ],
            price: 30,
            rating: 4.7,
            badges: ["New"],
            available: true,
            diet: "veg",
            allowCakeMessage: true,
            variants: [
              {
                id: uuid(),
                name: "Size",
                options: [
                  { label: "0.5 kg", priceDelta: 0 },
                  { label: "1 kg", priceDelta: 12 },
                ],
              },
            ],
            addons: [],
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            categoryId: catByName(bakeryId, "Pastries"),
            name: "Butter Croissant",
            description: "Flaky, buttery French classic. Baked every morning.",
            images: [
              "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800",
            ],
            price: 4,
            rating: 4.9,
            badges: [],
            available: true,
            addons: [],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            categoryId: catByName(bakeryId, "Pastries"),
            name: "Almond Danish",
            description: "Sweet almond paste in flaky pastry.",
            images: [
              "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
            ],
            price: 5,
            rating: 4.6,
            badges: [],
            available: true,
            addons: [],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            categoryId: catByName(bakeryId, "Breads"),
            name: "Sourdough Loaf",
            description: "Traditionally leavened, crackling crust.",
            images: [
              "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
              "https://images.unsplash.com/photo-1568254183919-78a4f43a2877?w=800",
            ],
            price: 7,
            rating: 4.8,
            badges: ["Popular"],
            available: true,
            addons: [],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: bakeryId,
            categoryId: catByName(bakeryId, "Cookies"),
            name: "Choc Chip Cookies (6 pack)",
            description: "Gooey centers, crisp edges.",
            images: [
              "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=800",
            ],
            price: 9,
            discountPrice: 7.5,
            rating: 4.7,
            badges: ["Discount"],
            available: true,
            addons: [],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: cafeId,
            categoryId: catByName(cafeId, "Coffee"),
            name: "Cappuccino",
            description: "Espresso with velvety milk foam.",
            images: [
              "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800",
            ],
            price: 4.5,
            rating: 4.8,
            badges: [],
            available: true,
            variants: [
              {
                id: uuid(),
                name: "Size",
                options: [
                  { label: "Small", priceDelta: 0 },
                  { label: "Regular", priceDelta: 0.75 },
                  { label: "Large", priceDelta: 1.5 },
                ],
              },
            ],
            addons: [
              { id: uuid(), name: "Extra shot", price: 1 },
              { id: uuid(), name: "Oat milk", price: 0.5 },
            ],
          },
          {
            id: uuid(),
            tenantId: cafeId,
            categoryId: catByName(cafeId, "Coffee"),
            name: "Iced Latte",
            description: "Chilled espresso with cold milk.",
            images: [
              "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=800",
            ],
            price: 5,
            rating: 4.7,
            badges: ["Cold"],
            available: true,
            addons: [{ id: uuid(), name: "Vanilla syrup", price: 0.5 }],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: cafeId,
            categoryId: catByName(cafeId, "Breakfast"),
            name: "Avocado Toast",
            description: "Sourdough, smashed avo, chilli flakes.",
            images: [
              "https://images.unsplash.com/photo-1541519227354-08fa5d50c44d?w=800",
            ],
            price: 9,
            rating: 4.6,
            badges: ["Healthy"],
            available: true,
            addons: [{ id: uuid(), name: "Poached egg", price: 2 }],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: cafeId,
            categoryId: catByName(cafeId, "Sandwiches"),
            name: "Grilled Chicken Panini",
            description: "Chicken, mozzarella, pesto on ciabatta.",
            images: [
              "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=800",
            ],
            price: 11,
            rating: 4.7,
            badges: [],
            available: true,
            addons: [],
            variants: [],
          },
          {
            id: uuid(),
            tenantId: cafeId,
            categoryId: catByName(cafeId, "Drinks"),
            name: "Mango Smoothie",
            description: "Fresh mango, yogurt, honey.",
            images: [
              "https://images.unsplash.com/photo-1546173159-315724a31696?w=800",
            ],
            price: 6,
            rating: 4.5,
            badges: [],
            available: true,
            addons: [],
            variants: [],
          },
        ];

        for (const product of products) {
          if (!want(demoSlugByTenantId[product.tenantId])) continue;
          await db.query(
            `INSERT INTO products (id, "tenantId", "categoryId", name, description, images, price, "discountPrice", rating, badges, available, diet, "allowCakeMessage", variants, addons)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
            [
              product.id,
              product.tenantId,
              product.categoryId,
              product.name,
              product.description,
              jsonValue(product.images),
              product.price,
              product.discountPrice || null,
              product.rating || null,
              jsonValue(product.badges),
              product.available,
              product.diet || "veg",
              product.allowCakeMessage || false,
              jsonValue(product.variants),
              jsonValue(product.addons),
            ],
          );
        }

        const users = [
          {
            id: uuid(),
            tenantId: bakeryId,
            email: "owner@royalbakery.com",
            passwordHash: hashPassword("password123"),
            name: "Royal Owner",
            role: "owner",
          },
          {
            id: uuid(),
            tenantId: cafeId,
            email: "owner@sunrisecafe.com",
            passwordHash: hashPassword("password123"),
            name: "Cafe Owner",
            role: "owner",
          },
        ];

        for (const user of users) {
          if (!want(demoSlugByTenantId[user.tenantId])) continue;
          await db.query(
            `INSERT INTO users (id, "tenantId", email, "passwordHash", name, role)
           VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              user.id,
              user.tenantId,
              user.email,
              user.passwordHash,
              user.name,
              user.role,
            ],
          );
        }

        for (const salon of salonTenants) {
          if (!want(salon.slug)) continue;
          await insertStarterCatalog(db, salon, "salon");
        }
      }

      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    }

    return {
      seeded: true,
      tenants: missingDemos.map((slug) => ({ slug })),
    };
  })();

  try {
    return await seeding;
  } finally {
    seeding = null;
  }
}

/* =========================================================
   CLI SEED
========================================================= */

if (process.argv[1] && process.argv[1].endsWith("seed.js")) {
  seedIfEmpty()
    .then((result) => {
      console.log("🌱 SEED RESULT:", result);
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ SEED FAILED:", error);
      process.exit(1);
    });
}
