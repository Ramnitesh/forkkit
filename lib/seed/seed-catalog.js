/*
 * Categories, products and hotel rooms for demo businesses created by this run.
 * Used by lib/seed/seed.js.
 */
import { v4 as uuid } from "uuid";
import { jsonValue, RETAIL_CATALOGUE } from "./seed-shared.js";

export async function insertDemoCatalog(db, { bakeryId, cafeId, retailId, hotelId, newTenantIds }) {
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
}
