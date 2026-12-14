/*
 * What several parts of the demo seed use: JSON columns and the retail catalogue.
 * Used by lib/seed/seed.js.
 */

export const jsonValue = (value) => {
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
export const RETAIL_CATALOGUE = [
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
