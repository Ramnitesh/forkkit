/*
 * Brings the catalogue of an already seeded hotel or retail demo up to date.
 * Used by lib/seed/seed.js.
 */
import { v4 as uuid } from "uuid";
import { jsonValue, RETAIL_CATALOGUE } from "./seed-shared.js";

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
export async function backfillHotelDemo(db) {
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
export async function backfillRetailDemo(db) {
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
