import "dotenv/config";

if (process.env.ALLOW_DEMO_SEED !== "true") {
  throw new Error(
    "Demo seed disabled. Set ALLOW_DEMO_SEED=true only for an approved non-production or disposable database.",
  );
}

import { getDb, ensureSchema } from "./mongodb.js";
import { hashPassword } from "./auth.js";
import { v4 as uuid } from "uuid";
import { getDefaultIndustrySetup } from "./industry-setup.js";
import { backfillProductSlugs, migrateProductSlugs } from "./product-slug.js";
import { withTransaction } from "./transaction.mjs";

const jsonValue = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "object") return JSON.stringify(value);
  return value;
};

/*
 * The demo retail catalogue, on top of the three originals seeded with
 * ModernMart. Kept here so both a fresh seed and the backfill below (which
 * tops up a database that predates the catalogue) read from one list.
 *
 * Tuple: [name, category, price, discountPrice, rating, stockQty, image, badges].
 * `stockQty: 0` is a deliberately out-of-stock line, and a non-null
 * discountPrice gives the home page's offers rail something to show.
 */
const RETAIL_CATALOGUE = [
  // Clothing
  ["Oversized Hoodie", "Clothing", 1799, 1399, 4.6, 18, "https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800", ["Bestseller"]],
  ["Slim Fit Jeans", "Clothing", 2299, null, 4.5, 12, "https://images.unsplash.com/photo-1542272604-787c3835535d?w=800", []],
  ["Linen Shirt", "Clothing", 1499, null, 4.7, 9, "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800", ["New"]],
  ["Floral Dress", "Clothing", 2599, 1999, 4.8, 6, "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800", []],
  ["Denim Jacket", "Clothing", 2999, null, 4.6, 7, "https://images.unsplash.com/photo-1543076447-215ad9ba6923?w=800", []],
  ["Graphic Tee", "Clothing", 799, 599, 4.3, 30, "https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=800", []],
  ["Track Pants", "Clothing", 1099, null, 4.2, 15, "https://images.unsplash.com/photo-1552902865-b72c031ac5ea?w=800", []],
  ["Wool Sweater", "Clothing", 1999, null, 4.7, 5, "https://images.unsplash.com/photo-1576871337622-98d48d1cf531?w=800", []],
  ["Cotton Kurti", "Clothing", 1299, 999, 4.4, 20, "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?w=800", []],
  // Accessories
  ["Leather Belt", "Accessories", 899, null, 4.5, 22, "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800", []],
  ["Aviator Sunglasses", "Accessories", 1299, 999, 4.6, 14, "https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=800", ["Trending"]],
  ["Canvas Backpack", "Accessories", 1899, null, 4.7, 10, "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800", []],
  ["Analog Watch", "Accessories", 3499, 2799, 4.8, 8, "https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=800", ["Premium"]],
  ["Silk Scarf", "Accessories", 699, null, 4.3, 25, "https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=800", []],
  ["Leather Wallet", "Accessories", 1199, null, 4.6, 17, "https://images.unsplash.com/photo-1627123424574-724758594e93?w=800", []],
  ["Beanie", "Accessories", 599, null, 4.4, 0, "https://images.unsplash.com/photo-1576871337622-98d48d1cf531?w=800", []],
  ["Sneakers", "Accessories", 2799, 2199, 4.7, 11, "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=800", ["Bestseller"]],
  // Home
  ["Ceramic Vase", "Home", 999, null, 4.5, 16, "https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?w=800", []],
  ["Throw Pillow", "Home", 799, null, 4.4, 24, "https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=800", []],
  ["Scented Candle", "Home", 499, 349, 4.8, 40, "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=800", ["Popular"]],
  ["Wall Clock", "Home", 1299, null, 4.5, 9, "https://images.unsplash.com/photo-1563861826100-9cb868fdbe1c?w=800", []],
  ["Area Rug", "Home", 3999, 3199, 4.6, 4, "https://images.unsplash.com/photo-1600166898405-da9535204843?w=800", []],
  ["Coffee Mug Set", "Home", 899, null, 4.3, 33, "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=800", []],
  ["Fairy Lights", "Home", 599, null, 4.2, 0, "https://images.unsplash.com/photo-1513161455079-7dc1de15ef3e?w=800", []],
  ["Bookshelf", "Home", 5499, null, 4.7, 3, "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800", []],
  ["Desk Organizer", "Home", 749, null, 4.4, 21, "https://images.unsplash.com/photo-1544816155-12df9643f363?w=800", []],
];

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
   DEMO DATA SEED GUARD
========================================================= */

    const { rows: existingRows } = await db.query(
      "SELECT slug FROM tenants",
    );
    const existingSlugs = new Set(existingRows.map((row) => row.slug));

    const bakeryId = uuid();
    const cafeId = uuid();
    const retailId = uuid();
    const hotelId = uuid();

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

    await withTransaction(db, async (client) => {
      const db = client;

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

      if (newTenantIds.size) {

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

        const catsRetail = [
          {
            id: uuid(),
            tenantId: retailId,
            name: "Clothing",
            order: 1,
            icon: "👕",
          },
          {
            id: uuid(),
            tenantId: retailId,
            name: "Accessories",
            order: 2,
            icon: "🧢",
          },
          {
            id: uuid(),
            tenantId: retailId,
            name: "Home",
            order: 3,
            icon: "🏠",
          },
        ];

        const catsHotel = [
          {
            id: uuid(),
            tenantId: hotelId,
            name: "Rooms",
            order: 1,
            icon: "🛏️",
          },
          {
            id: uuid(),
            tenantId: hotelId,
            name: "Suites",
            order: 2,
            icon: "🛎️",
          },
          {
            id: uuid(),
            tenantId: hotelId,
            name: "Dining",
            order: 3,
            icon: "🍽️",
          },
        ];

        for (const category of [...cats, ...catsRetail, ...catsHotel]) {
          if (!newTenantIds.has(category.tenantId)) continue;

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

        const catByNameAll = (tid, name) => {
          const all = [...cats, ...catsRetail, ...catsHotel];
          return all.find((c) => c.tenantId === tid && c.name === name).id;
        };
        const catByName = catByNameAll;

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

        const productsRetail = [
          {
            id: uuid(),
            tenantId: retailId,
            categoryId: catByName(retailId, "Clothing"),
            name: "Classic T-Shirt",
            description: "Soft cotton tee for everyday wear.",
            images: [
              "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800",
            ],
            price: 999,
            rating: 4.8,
            badges: ["Popular"],
            available: true,
            diet: "veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
            stockQty: 25,
          },
          {
            id: uuid(),
            tenantId: retailId,
            categoryId: catByName(retailId, "Accessories"),
            name: "Trendy Cap",
            description: "Adjustable cap to complete your look.",
            images: [
              "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=800",
            ],
            price: 499,
            rating: 4.7,
            badges: [],
            available: true,
            diet: "veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
            stockQty: 4,
          },
          {
            id: uuid(),
            tenantId: retailId,
            categoryId: catByName(retailId, "Home"),
            name: "Table Lamp",
            description: "Warm ambient lighting for your space.",
            images: [
              "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=800",
            ],
            price: 1499,
            rating: 4.9,
            badges: ["New"],
            available: true,
            diet: "veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
            stockQty: 0,
          },
        ];

        /*
         * Round the store out to a few dozen lines, so the shop page's
         * pagination and a product page's "you may also like" rail have
         * something to show. See RETAIL_CATALOGUE at the top of the file.
         */
        for (const entry of RETAIL_CATALOGUE) {
          const [
            name,
            category,
            price,
            discountPrice,
            rating,
            stockQty,
            image,
            badges,
          ] = entry;

          productsRetail.push({
            id: uuid(),
            tenantId: retailId,
            categoryId: catByName(retailId, category),
            name,
            description: `${name} - from our ${category.toLowerCase()} collection.`,
            images: [image],
            price,
            discountPrice: discountPrice || null,
            rating,
            badges: badges || [],
            available: true,
            diet: "veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
            stockQty,
          });
        }

        /*
         * Hotel rooms are *resources* (a per-night price plus a stock count),
         * not products - the products list is the food / room-service menu
         * offered to guests.
         */
        const productsHotel = [
          {
            id: uuid(),
            tenantId: hotelId,
            categoryId: catByName(hotelId, "Dining"),
            name: "Club Sandwich",
            description: "Triple-decker with grilled chicken and fries.",
            images: [
              "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=800",
            ],
            price: 420,
            rating: 4.6,
            badges: ["Bestseller"],
            available: true,
            diet: "non-veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
          },
          {
            id: uuid(),
            tenantId: hotelId,
            categoryId: catByName(hotelId, "Dining"),
            name: "Margherita Pizza",
            description: "Wood-fired with fresh basil and mozzarella.",
            images: [
              "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800",
            ],
            price: 520,
            rating: 4.7,
            badges: [],
            available: true,
            diet: "veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
          },
          {
            id: uuid(),
            tenantId: hotelId,
            categoryId: catByName(hotelId, "Dining"),
            name: "Masala Chai",
            description: "Spiced Indian tea, served hot.",
            images: [
              "https://images.unsplash.com/photo-1597318181409-cf64d0b5d8a2?w=800",
            ],
            price: 120,
            rating: 4.8,
            badges: [],
            available: true,
            diet: "veg",
            allowCakeMessage: false,
            variants: [],
            addons: [],
          },
        ];

        const allProducts = [...products, ...productsRetail, ...productsHotel];

        for (const product of allProducts) {
          if (!newTenantIds.has(product.tenantId)) continue;

          await db.query(
            `INSERT INTO products (id, "tenantId", "categoryId", name, description, images, price, "discountPrice", rating, badges, available, diet, "allowCakeMessage", variants, addons, "stockQty")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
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
              product.stockQty ?? null,
            ],
          );
        }

        /*
         * Bookable rooms for the hotel demo. `stockQty` is how many rooms of
         * this type exist and `price` is the nightly rate; the booking flow
         * blocks one unit per night across the stay, so five Deluxe Rooms can
         * host five concurrent bookings.
         */
        if (newTenantIds.has(hotelId)) {
          const resourcesHotel = [
            {
              id: uuid(),
              name: "Deluxe Room",
              type: "room",
              zone: "City view",
              capacity: 2,
              stockQty: 5,
              price: 3500,
              images: [
                "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800",
              ],
            },
            {
              id: uuid(),
              name: "Executive Suite",
              type: "room",
              zone: "Top floor",
              capacity: 3,
              stockQty: 2,
              price: 7500,
              images: [
                "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800",
              ],
            },
          ];

          let hotelResourceOrder = 1;

          for (const resource of resourcesHotel) {
            await db.query(
              `INSERT INTO resources (id, "tenantId", name, type, zone, capacity, "stockQty", price, images, "orderIndex", "isActive", "createdAt")
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, $11)`,
              [
                resource.id,
                hotelId,
                resource.name,
                resource.type,
                resource.zone,
                resource.capacity,
                resource.stockQty,
                resource.price,
                jsonValue(resource.images),
                hotelResourceOrder++,
                new Date().toISOString(),
              ],
            );
          }
        }

        const users = [
          {
            id: uuid(),
            tenantId: bakeryId,
            email: "owner@royalbakery.com",
            phone: "8888888881",
            passwordHash: hashPassword("password123"),
            name: "Royal Owner",
            role: "owner",
          },
          {
            id: uuid(),
            tenantId: cafeId,
            email: "owner@sunrisecafe.com",
            phone: "8888888882",
            passwordHash: hashPassword("password123"),
            name: "Cafe Owner",
            role: "owner",
          },
          {
            id: uuid(),
            tenantId: retailId,
            email: "owner@modernmart.com",
            phone: "8888888889",
            passwordHash: hashPassword("password123"),
            name: "ModernMart Owner",
            role: "owner",
          },
          {
            id: uuid(),
            tenantId: hotelId,
            email: "owner@grandstay.com",
            phone: "8888888885",
            passwordHash: hashPassword("password123"),
            name: "GrandStay Owner",
            role: "owner",
          },
        ];

        for (const user of users) {
          if (!newTenantIds.has(user.tenantId)) continue;

          await db.query(
            `INSERT INTO users (id, "tenantId", email, phone, "passwordHash", name, role)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT DO NOTHING`,
            [
              user.id,
              user.tenantId,
              user.email,
              user.phone,
              user.passwordHash,
              user.name,
              user.role,
            ],
          );
        }
      }

      /*
       * Hotel demo backfill.
       *
       * The room-as-resource model was added after the demo tenants were first
       * seeded, so an existing database still has grandstay's rooms as
       * *products* and no bookable resources. Re-seeding repairs that in place
       * without duplicating anything: ensure the Dining category and its menu
       * items exist, drop the legacy room products, and create the room
       * resources only when the tenant has none.
       */
      {
        const { rows: hotelRows } = await db.query(
          "SELECT id FROM tenants WHERE slug = $1 LIMIT 1",
          ["grandstay"],
        );

        const grandstayId = hotelRows[0]?.id;

        if (grandstayId) {
          const { rows: diningRows } = await db.query(
            `SELECT id FROM categories WHERE "tenantId" = $1 AND name = 'Dining' LIMIT 1`,
            [grandstayId],
          );

          let diningId = diningRows[0]?.id;

          if (!diningId) {
            diningId = uuid();

            await db.query(
              `INSERT INTO categories (id, "tenantId", name, "orderIndex", icon)
               VALUES ($1, $2, 'Dining', 3, '🍽️')`,
              [diningId, grandstayId],
            );
          }

          const hotelMenu = [
            {
              name: "Club Sandwich",
              description: "Triple-decker with grilled chicken and fries.",
              images: [
                "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=800",
              ],
              price: 420,
              rating: 4.6,
              diet: "non-veg",
            },
            {
              name: "Margherita Pizza",
              description: "Wood-fired with fresh basil and mozzarella.",
              images: [
                "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800",
              ],
              price: 520,
              rating: 4.7,
              diet: "veg",
            },
            {
              name: "Masala Chai",
              description: "Spiced Indian tea, served hot.",
              images: [
                "https://images.unsplash.com/photo-1597318181409-cf64d0b5d8a2?w=800",
              ],
              price: 120,
              rating: 4.8,
              diet: "veg",
            },
          ];

          for (const item of hotelMenu) {
            const { rows: existingProduct } = await db.query(
              `SELECT id FROM products WHERE "tenantId" = $1 AND name = $2 LIMIT 1`,
              [grandstayId, item.name],
            );

            if (existingProduct.length) continue;

            await db.query(
              `INSERT INTO products (id, "tenantId", "categoryId", name, description, images, price, "discountPrice", rating, badges, available, diet, "allowCakeMessage", variants, addons)
               VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, true, $10, false, $11, $12)`,
              [
                uuid(),
                grandstayId,
                diningId,
                item.name,
                item.description,
                jsonValue(item.images),
                item.price,
                item.rating,
                jsonValue([]),
                item.diet,
                jsonValue([]),
                jsonValue([]),
              ],
            );
          }

          /* The rooms are resources now, not products - remove the old rows. */
          await db.query(
            `DELETE FROM products
             WHERE "tenantId" = $1
               AND name IN ('Deluxe Room', 'Executive Suite')`,
            [grandstayId],
          );

          const { rows: resourceRows } = await db.query(
            `SELECT COUNT(*)::int AS count FROM resources WHERE "tenantId" = $1`,
            [grandstayId],
          );

          if (Number(resourceRows[0]?.count || 0) === 0) {
            const hotelRooms = [
              {
                name: "Deluxe Room",
                zone: "City view",
                capacity: 2,
                stockQty: 5,
                price: 3500,
                images: [
                  "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800",
                ],
              },
              {
                name: "Executive Suite",
                zone: "Top floor",
                capacity: 3,
                stockQty: 2,
                price: 7500,
                images: [
                  "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800",
                ],
              },
            ];

            let roomOrder = 1;

            for (const room of hotelRooms) {
              await db.query(
                `INSERT INTO resources (id, "tenantId", name, type, zone, capacity, "stockQty", price, images, "orderIndex", "isActive", "createdAt")
                 VALUES ($1, $2, $3, 'room', $4, $5, $6, $7, $8, $9, true, $10)`,
                [
                  uuid(),
                  grandstayId,
                  room.name,
                  room.zone,
                  room.capacity,
                  room.stockQty,
                  room.price,
                  jsonValue(room.images),
                  roomOrder++,
                  new Date().toISOString(),
                ],
              );
            }
          }
        }
      }

      /*
       * Retail stock backfill. The count was added after modernmart was
       * first seeded, so seed it once for the demo products - only where it
       * is unset, so a business editing its own stock is never overwritten.
       */
      {
        const { rows: retailRows } = await db.query(
          "SELECT id FROM tenants WHERE slug = $1 LIMIT 1",
          ["modernmart"],
        );

        const modernmartId = retailRows[0]?.id;

        if (modernmartId) {
          const retailStock = {
            "Classic T-Shirt": 25,
            "Trendy Cap": 4,
            "Table Lamp": 0,
          };

          for (const [productName, stock] of Object.entries(retailStock)) {
            await db.query(
              `UPDATE products
               SET "stockQty" = $3
               WHERE "tenantId" = $1
                 AND name = $2
                 AND "stockQty" IS NULL`,
              [modernmartId, productName, stock],
            );
          }

          /*
           * Catalogue backfill. Products are only inserted for a brand-new
           * tenant, so a database seeded before the catalogue grew would keep
           * the original three and never show the shop page's pagination or
           * the related-products rail. Insert the extras by name where they
           * are missing; nothing that already exists is touched.
           */
          const { rows: retailCats } = await db.query(
            `SELECT id, name FROM categories WHERE "tenantId" = $1`,
            [modernmartId],
          );

          const retailCatByName = Object.fromEntries(
            retailCats.map((category) => [category.name, category.id]),
          );

          for (const entry of RETAIL_CATALOGUE) {
            const [
              name,
              category,
              price,
              discountPrice,
              rating,
              stockQty,
              image,
              badges,
            ] = entry;

            const { rows: existingProduct } = await db.query(
              `SELECT id FROM products WHERE "tenantId" = $1 AND name = $2 LIMIT 1`,
              [modernmartId, name],
            );

            if (existingProduct.length) continue;

            await db.query(
              `INSERT INTO products (id, "tenantId", "categoryId", name, description, images, price, "discountPrice", rating, badges, available, diet, "allowCakeMessage", variants, addons, "stockQty")
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, 'veg', false, $11, $12, $13)`,
              [
                uuid(),
                modernmartId,
                retailCatByName[category] || null,
                name,
                `${name} - from our ${category.toLowerCase()} collection.`,
                jsonValue([image]),
                price,
                discountPrice || null,
                rating,
                jsonValue(badges || []),
                jsonValue([]),
                jsonValue([]),
                stockQty,
              ],
            );
          }
        }
      }

      // Keep each demo tenant's business number and owner login phone in sync.
      // Owners log in with a phone OTP, so the owner's phone must equal the
      // business number. Runs even when tenants already exist so re-seeding
      // updates numbers without duplicating rows.
      const demoPhones = {
        royalbakery: "8888888881",
        sunrisecafe: "8888888882",
        modernmart: "8888888889",
        grandstay: "8888888885",
      };

      for (const [slug, demoPhone] of Object.entries(demoPhones)) {
        const { rows: tenantRows } = await db.query(
          "SELECT id FROM tenants WHERE slug = $1 LIMIT 1",
          [slug],
        );

        const tenantId = tenantRows[0]?.id;
        if (!tenantId) continue;

        await db.query(
          `UPDATE tenants
           SET "whatsappNumber" = $2, phone = $2
           WHERE id = $1`,
          [tenantId, demoPhone],
        );

        await db.query(
          `UPDATE users
           SET phone = $2
           WHERE "tenantId" = $1 AND role = 'owner'`,
          [tenantId, demoPhone],
        );
      }

      /*
       * Activate storefrontPro for the two newly added industries so their
       * bespoke layouts render out of the box: modernmart (retail, Myntra-style)
       * and grandstay (hotel, Booking.com-style). Royal Bakery and Sunrise Cafe
       * stay on the classic layouts, so both variants (pro on / off) are
       * available to test side by side.
       */
      for (const slug of ["modernmart", "grandstay"]) {
        const { rows: proRows } = await db.query(
          "SELECT id FROM tenants WHERE slug = $1 LIMIT 1",
          [slug],
        );

        const proTenantId = proRows[0]?.id;

        if (!proTenantId) continue;

        /*
         * Repair as well as create. A previous demo run (or the owner
         * toggling the plan off in the dashboard) can leave a `deactivated`
         * row behind, and an insert-only guard would then keep the bespoke
         * layout hidden. Flip any existing row active, then create one only
         * when none exists.
         */
        await db.query(
          `UPDATE feature_activations
           SET status = 'active', "expiresAt" = NULL
           WHERE "tenantId" = $1 AND "featureKey" = $2`,
          [proTenantId, "storefrontPro"],
        );

        await db.query(
          `INSERT INTO feature_activations (id, "tenantId", "featureKey", status, "startedAt", "createdAt")
           SELECT $1, $2, $3, 'active', NOW()::text, NOW()::text
           WHERE NOT EXISTS (
             SELECT 1 FROM feature_activations fa
             WHERE fa."tenantId" = $2 AND fa."featureKey" = $3
           )`,
          [uuid(), proTenantId, "storefrontPro"],
        );
      }

      /*
       * GrandStay demo subscription.
       *
       * Room bookings are a Growth-plan feature, so the hotel demo needs an
       * active subscription for its booking flow to be reachable. Without it
       * the storefront degrades to a WhatsApp enquiry and POST /api/booking
       * answers 403 plan_required. Created only when the tenant has no
       * subscription for the plan, so re-seeding never stacks duplicates.
       */
      {
        const { rows: planRows } = await db.query(
          "SELECT id FROM subscription_plans WHERE slug = 'growth' LIMIT 1",
        );

        const growthPlanId = planRows[0]?.id;

        const { rows: hotelTenantRows } = await db.query(
          "SELECT id FROM tenants WHERE slug = 'grandstay' LIMIT 1",
        );

        const hotelTenantId = hotelTenantRows[0]?.id;

        if (growthPlanId && hotelTenantId) {
          const { rows: existingSub } = await db.query(
            `SELECT id FROM subscriptions
             WHERE "tenantId" = $1 AND "planId" = $2
             LIMIT 1`,
            [hotelTenantId, growthPlanId],
          );

          if (!existingSub.length) {
            /*
             * ISO timestamps, not NOW()::text. The subscription reads order
             * by `createdAt` as text, and the app writes ISO strings - mixing
             * Postgres' "YYYY-MM-DD hh:mm:ss+TZ" format in makes the newer
             * (Growth) row sort *before* the older free one and lose.
             */
            const startedAt = new Date();

            const expiresAt = new Date(
              startedAt.getTime() + 365 * 24 * 60 * 60 * 1000,
            );

            await db.query(
              `INSERT INTO subscriptions (id, "tenantId", status, amount, "startedAt", "expiresAt", "autoRenew", "createdAt", "planId")
               VALUES ($1, $2, 'active', $3, $4, $5, false, $6, $7)`,
              [
                uuid(),
                hotelTenantId,
                1999,
                startedAt.toISOString(),
                expiresAt.toISOString(),
                startedAt.toISOString(),
                growthPlanId,
              ],
            );
          }
        }
      }

    });

    await backfillProductSlugs(db);
    await migrateProductSlugs(db);

    return {
      seeded: true,
      tenants: [{ slug: "royalbakery" }, { slug: "sunrisecafe" }, { slug: "modernmart" }, { slug: "grandstay" }],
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
