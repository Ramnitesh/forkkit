/**
 * Accommodation businesses (hotels and guest houses) are built around
 * bookable resources (rooms), so they get the Resources screen without the
 * full bookings add-on, a hard cap on how many room types they can list, and
 * two starter rooms when the business is created.
 *
 * Client-safe: no database or Node-only imports, so the dashboard sidebar and
 * the storefront templates can use the same detection as the API routes.
 */

export const ACCOMMODATION_TYPES = [
  "hotel",
  "guest_house",
  "guest-house",
];

/** Hotels are capped at three room/resource types. */
export const ACCOMMODATION_RESOURCE_LIMIT = 3;

function businessKeys(value) {
  if (!value) return [];

  if (typeof value === "string") {
    return [value.trim().toLowerCase()].filter(Boolean);
  }

  return [value.template, value.industry]
    .map((key) => String(key || "").trim().toLowerCase())
    .filter(Boolean);
}

/** True for a hotel / guest house, by template or by industry slug. */
export function isAccommodationBusiness(value) {
  return businessKeys(value).some((key) =>
    ACCOMMODATION_TYPES.includes(key),
  );
}

/*
 * The two room types a new property starts with. They mirror the demo hotel
 * in lib/seed/seed.js so a freshly created business looks complete on the
 * storefront straight away. `stockQty` is the number of identical rooms and
 * `price` is the nightly rate.
 */
const HOTEL_RESOURCES = [
  {
    name: "Deluxe Room",
    type: "room",
    zone: "City view",
    capacity: 2,
    stockQty: 5,
    price: 3500,
    description:
      "Spacious room with a city view, free Wi-Fi and daily housekeeping.",
    amenities: ["Free Wi-Fi", "Air conditioning", "Daily housekeeping"],
    images: [
      "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800",
    ],
  },
  {
    name: "Executive Suite",
    type: "room",
    zone: "Top floor",
    capacity: 3,
    stockQty: 2,
    price: 7500,
    description:
      "Suite with a separate living area, premium amenities and skyline views.",
    amenities: ["Free Wi-Fi", "Air conditioning", "Living area"],
    images: [
      "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800",
    ],
  },
];

const GUEST_HOUSE_RESOURCES = [
  {
    name: "Single Room",
    type: "room",
    zone: "Garden view",
    capacity: 1,
    stockQty: 3,
    price: 1499,
    description:
      "Cozy private room with a comfortable single bed and free Wi-Fi.",
    amenities: ["Free Wi-Fi", "Private bathroom"],
    images: [
      "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=800",
    ],
  },
  {
    name: "Double Room",
    type: "room",
    zone: "Private bath",
    capacity: 2,
    stockQty: 2,
    price: 2499,
    description:
      "Room for two with a private bathroom and home-style meals available.",
    amenities: ["Free Wi-Fi", "Private bathroom", "Breakfast available"],
    images: [
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800",
    ],
  },
];

/*
 * Hotels earn from their restaurant as well as their rooms. These are the
 * default menu products created with the business - rooms themselves live in
 * `resources`, so the two lists together make a complete property storefront.
 */
const HOTEL_MENU = {
  categories: [
    { name: "Restaurant", icon: "🍽️" },
    { name: "Beverages", icon: "☕" },
  ],
  products: [
    {
      cat: "Restaurant",
      name: "Club Sandwich",
      description: "Triple-decker with grilled chicken and fries.",
      price: 420,
      rating: 4.6,
      badges: ["Bestseller"],
      diet: "non-veg",
      images: [
        "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=800",
      ],
    },
    {
      cat: "Restaurant",
      name: "Margherita Pizza",
      description: "Wood-fired with fresh basil and mozzarella.",
      price: 520,
      rating: 4.7,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800",
      ],
    },
    {
      cat: "Restaurant",
      name: "Paneer Butter Masala",
      description: "Creamy tomato gravy with soft paneer.",
      price: 380,
      rating: 4.8,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800",
      ],
    },
    {
      cat: "Restaurant",
      name: "Veg Biryani",
      description: "Fragrant basmati rice with vegetables and spices.",
      price: 340,
      rating: 4.7,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1563379091339-03246963d96e?w=800",
      ],
    },
    {
      cat: "Beverages",
      name: "Masala Chai",
      description: "Spiced Indian tea, served hot.",
      price: 120,
      rating: 4.8,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1597318181409-cf64d0b5d8a2?w=800",
      ],
    },
    {
      cat: "Beverages",
      name: "Cold Coffee",
      description: "Chilled coffee blended with milk and ice.",
      price: 180,
      rating: 4.6,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=800",
      ],
    },
  ],
};

const GUEST_HOUSE_MENU = {
  categories: [
    { name: "Home-style Meals", icon: "🍛" },
    { name: "Beverages", icon: "☕" },
  ],
  products: [
    {
      cat: "Home-style Meals",
      name: "Thali Meal",
      description: "Home-style Indian thali with seasonal vegetables.",
      price: 399,
      rating: 4.7,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800",
      ],
    },
    {
      cat: "Home-style Meals",
      name: "Veg Poha",
      description: "Light flattened-rice breakfast with peanuts and lemon.",
      price: 149,
      rating: 4.6,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=800",
      ],
    },
    {
      cat: "Home-style Meals",
      name: "Egg Curry with Rice",
      description: "Home-style egg curry served with steamed rice.",
      price: 249,
      rating: 4.5,
      diet: "non-veg",
      images: [
        "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=800",
      ],
    },
    {
      cat: "Beverages",
      name: "Masala Chai",
      description: "Spiced Indian tea, served hot.",
      price: 120,
      rating: 4.8,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1597318181409-cf64d0b5d8a2?w=800",
      ],
    },
    {
      cat: "Beverages",
      name: "Filter Coffee",
      description: "Strong South Indian filter coffee with milk.",
      price: 90,
      rating: 4.7,
      diet: "veg",
      images: [
        "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800",
      ],
    },
  ],
};

/** Pick the hotel or guest-house variant from a template/industry value. */
function accommodationKind(value) {
  if (!value) return "";

  if (typeof value === "string") return value.trim().toLowerCase();

  return String(value.industry || value.template || "")
    .trim()
    .toLowerCase();
}

/**
 * Starter resources for an accommodation business. Returns a fresh copy so
 * callers can adjust the rows before inserting them.
 */
export function getDefaultAccommodationResources(value) {
  if (!isAccommodationBusiness(value)) return [];

  const defaults = accommodationKind(value).includes("guest")
    ? GUEST_HOUSE_RESOURCES
    : HOTEL_RESOURCES;

  return defaults.map((resource) => ({
    ...resource,
    amenities: [...resource.amenities],
    images: [...resource.images],
  }));
}

/**
 * Starter restaurant / meals menu for an accommodation business. Rooms are
 * seeded separately as resources, so the storefront shows both.
 */
export function getDefaultAccommodationMenu(value) {
  if (!isAccommodationBusiness(value)) {
    return { categories: [], products: [] };
  }

  const menu = accommodationKind(value).includes("guest")
    ? GUEST_HOUSE_MENU
    : HOTEL_MENU;

  return {
    categories: menu.categories.map((category) => ({ ...category })),
    products: menu.products.map((product) => ({
      ...product,
      images: [...(product.images || [])],
      badges: [...(product.badges || [])],
    })),
  };
}
