/*
 * Food and beverage store types.
 * Merged into TEMPLATES by lib/storefront/templates.js.
 */
export const FOOD_TEMPLATES = {
  bakery: {
    label: "Bakery",
    labelKey: "bakery",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#a0522d",
      accentColor: "#d4a373",
      bgTint: "#fdf6ec",
      banner:
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=1600&q=80",
    },
    categories: [
      { name: "Cakes", icon: "🎂" },
      { name: "Pastries", icon: "🥐" },
      { name: "Breads", icon: "🍞" },
      { name: "Cookies", icon: "🍪" },
    ],
    products: [
      {
        cat: "Cakes",
        name: "Classic Chocolate Cake",
        description: "Rich Belgian chocolate layers with silky ganache.",
        price: 1499,
        discountPrice: 1199,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800",
        ],
        allowCakeMessage: true,
        variants: [
          {
            name: "Size",
            options: [
              { label: "0.5 kg", priceDelta: 0 },
              { label: "1 kg", priceDelta: 600 },
              { label: "2 kg", priceDelta: 1400 },
            ],
          },
        ],
        addons: [
          { name: "Candles", price: 50 },
          { name: "Gift wrap", price: 100 },
        ],
      },
      {
        cat: "Cakes",
        name: "Red Velvet Delight",
        description: "Moist red velvet with cream cheese frosting.",
        price: 1299,
        rating: 4.7,
        badges: ["New"],
        images: [
          "https://images.unsplash.com/photo-1586788680434-30d324b2d46f?w=800",
        ],
        allowCakeMessage: true,
        variants: [
          {
            name: "Size",
            options: [
              { label: "0.5 kg", priceDelta: 0 },
              { label: "1 kg", priceDelta: 500 },
            ],
          },
        ],
      },
      {
        cat: "Pastries",
        name: "Butter Croissant",
        description: "Flaky, buttery French classic. Baked every morning.",
        price: 120,
        rating: 4.9,
        images: [
          "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800",
        ],
      },
      {
        cat: "Pastries",
        name: "Almond Danish",
        description: "Sweet almond paste in flaky pastry.",
        price: 150,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
        ],
      },
      {
        cat: "Breads",
        name: "Sourdough Loaf",
        description: "Traditionally leavened, crackling crust.",
        price: 220,
        rating: 4.8,
        badges: ["Popular"],
        images: [
          "https://images.unsplash.com/photo-1568254183919-78a4f43a2877?w=800",
        ],
      },
      {
        cat: "Cookies",
        name: "Choc Chip Cookies (6 pack)",
        description: "Gooey centers, crisp edges.",
        price: 280,
        discountPrice: 240,
        rating: 4.7,
        badges: ["Save 15%"],
        images: [
          "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=800",
        ],
      },
    ],
  },

  // ============ Food & Beverage ============
  restaurant: {
    label: "Restaurant",
    labelKey: "restaurant",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#b91c1c",
      accentColor: "#fca5a5",
      bgTint: "#fef2f2",
      banner:
        "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1600&q=80",
    },
    categories: [
      { name: "Main Course", icon: "🍛" },
      { name: "Starters", icon: "🥗" },
      { name: "Pizza & Pasta", icon: "🍕" },
      { name: "Rice & Biryani", icon: "🍚" },
      { name: "Breads", icon: "🥖" },
      { name: "Desserts", icon: "🍰" },
      { name: "Beverages", icon: "🥤" },
    ],
    products: [
      {
        cat: "Main Course",
        name: "Paneer Butter Masala",
        description: "Soft paneer cooked in a rich, creamy tomato gravy.",
        price: 249,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800",
        ],
      },
      {
        cat: "Main Course",
        name: "Dal Makhani",
        description: "Slow-cooked black lentils finished with butter and cream.",
        price: 199,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=800",
        ],
      },
      {
        cat: "Starters",
        name: "Paneer Tikka",
        description: "Marinated paneer grilled with peppers and onions.",
        price: 249,
        rating: 4.7,
        badges: ["Popular"],
        images: [
          "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=800",
        ],
      },
      {
        cat: "Pizza & Pasta",
        name: "Farmhouse Pizza",
        description: "Loaded with fresh vegetables and mozzarella cheese.",
        price: 399,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800",
        ],
      },
      {
        cat: "Rice & Biryani",
        name: "Veg Biryani",
        description: "Fragrant basmati rice cooked with aromatic spices and vegetables.",
        price: 229,
        rating: 4.7,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1563379091339-03246963d96c?w=800",
        ],
      },
      {
        cat: "Breads",
        name: "Garlic Naan",
        description: "Soft tandoori naan topped with garlic and coriander.",
        price: 69,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=800",
        ],
      },
      {
        cat: "Desserts",
        name: "Gulab Jamun",
        description: "Soft milk-solid dumplings soaked in warm sugar syrup.",
        price: 99,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1601303516534-8d8f2c4e2b6b?w=800",
        ],
      },
      {
        cat: "Beverages",
        name: "Fresh Lime Soda",
        description: "Refreshing lime soda served sweet or salted.",
        price: 79,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1523371054106-bbf80586c33c?w=800",
        ],
        variants: [
          {
            name: "Style",
            options: [
              { label: "Sweet", priceDelta: 0 },
              { label: "Salted", priceDelta: 0 },
            ],
          },
        ],
      },
    ],
  },

  cafe: {
    label: "Café",
    labelKey: "cafe",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#ca8a04",
      accentColor: "#fde68a",
      bgTint: "#fffbeb",
      banner:
        "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=1600&q=80",
    },
    categories: [
      { name: "Espresso", icon: "☕" },
      { name: "Beverages", icon: "🧋" },
      { name: "Pastries", icon: "🥐" },
      { name: "Sandwiches", icon: "🥪" },
    ],
    products: [
      {
        cat: "Espresso",
        name: "Espresso",
        description: "Rich, double-shot espresso.",
        price: 69,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1511285560947-8130f44a22d2?w=800",
        ],
      },
      {
        cat: "Espresso",
        name: "Cappuccino",
        description: "Espresso with steamed milk and foam.",
        price: 160,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800",
        ],
      },
      {
        cat: "Beverages",
        name: "Cold Brew",
        description: "Slow-steeped, smooth and refreshing.",
        price: 149,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800",
        ],
      },
      {
        cat: "Pastries",
        name: "Butter Croissant",
        description: "Flaky, buttery French classic.",
        price: 120,
        rating: 4.9,
        images: [
          "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800",
        ],
      },
      {
        cat: "Pastries",
        name: "Almond Danish",
        description: "Sweet almond paste in flaky pastry.",
        price: 150,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800",
        ],
      },
      {
        cat: "Sandwiches",
        name: "Grilled Veg Sandwich",
        description: "Roasted veggies with pesto on toasted bread.",
        price: 169,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=800",
        ],
      },
    ],
  },

  tiffin: {
    label: "Tiffin service",
    labelKey: "tiffin",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#065f46",
      accentColor: "#a7f3d0",
      bgTint: "#ecfdf5",
      banner:
        "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=1600&q=80",
    },
    categories: [
      { name: "Lunch", icon: "🍛" },
      { name: "Dinner", icon: "🍝" },
      { name: "Snacks", icon: "🥪" },
      { name: "Combos", icon: "🍽️" },
    ],
    products: [
      {
        cat: "Lunch",
        name: "Veg Thali",
        description: "2 sabzi, dal, rice, roti, salad, sweet.",
        price: 149,
        rating: 4.7,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800",
        ],
      },
      {
        cat: "Dinner",
        name: "Non-Veg Special",
        description: "Chicken curry, rice, roti, dal, salad.",
        price: 199,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800",
        ],
      },
      {
        cat: "Combos",
        name: "Weekly Lunch Combo",
        description: "5-day lunch pack, delivered daily.",
        price: 799,
        discountPrice: 699,
        rating: 4.9,
        badges: ["Save 13%"],
        images: [
          "https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=800",
        ],
      },
    ],
  },

  cloud_kitchen: {
    label: "Cloud kitchen",
    labelKey: "cloud_kitchen",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#0f766e",
      accentColor: "#99f6e4",
      bgTint: "#f0fdfa",
      banner:
        "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1600&q=80",
    },
    categories: [
      { name: "Mains", icon: "🍝" },
      { name: "Starters", icon: "🍢" },
      { name: "Desserts", icon: "🍰" },
      { name: "Drinks", icon: "🧋" },
    ],
    products: [
      {
        cat: "Mains",
        name: "Butter Chicken",
        description: "Creamy tomato gravy, tender chicken, butter naan.",
        price: 349,
        rating: 4.8,
        badges: ["Popular"],
        images: [
          "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800",
        ],
      },
      {
        cat: "Starters",
        name: "Paneer Tikka",
        description: "Marinated cottage cheese, char-grilled.",
        price: 249,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=800",
        ],
      },
      {
        cat: "Drinks",
        name: "Fresh Lime Soda",
        description: "Sweet or salted, your choice.",
        price: 79,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1523371054106-bbf80586c33c?w=800",
        ],
        variants: [
          {
            name: "Style",
            options: [
              { label: "Sweet", priceDelta: 0 },
              { label: "Salted", priceDelta: 0 },
            ],
          },
        ],
      },
    ],
  },
  fresh_market: {
    label: "Fruits & Vegetables",
    labelKey: "fresh_market",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#166534",
      accentColor: "#84cc16",
      bgTint: "#f7fee7",
      banner:
        "https://images.unsplash.com/photo-1542838132-92c53300491e?w=1600&q=80",
    },
    categories: [
      { name: "Vegetables", icon: "🥕" },
      { name: "Fruits", icon: "🍎" },
    ],
    products: [
      {
        cat: "Vegetables",
        name: "Tomatoes (1 kg)",
        description: "Firm, ripe tomatoes for everyday cooking.",
        price: 40,
        rating: 4.7,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=800",
        ],
        variants: [
          {
            name: "Weight",
            options: [
              { label: "1 kg", priceDelta: 0 },
              { label: "2 kg", priceDelta: 40 },
              { label: "5 kg", priceDelta: 160 },
            ],
          },
        ],
      },
      {
        cat: "Vegetables",
        name: "Potatoes (1 kg)",
        description: "Clean, medium-sized potatoes.",
        price: 35,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=800",
        ],
        variants: [
          {
            name: "Weight",
            options: [
              { label: "1 kg", priceDelta: 0 },
              { label: "2 kg", priceDelta: 35 },
              { label: "5 kg", priceDelta: 140 },
            ],
          },
        ],
      },
      {
        cat: "Vegetables",
        name: "Onions (1 kg)",
        description: "Dry red onions that keep well.",
        price: 45,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=800",
        ],
        variants: [
          {
            name: "Weight",
            options: [
              { label: "1 kg", priceDelta: 0 },
              { label: "2 kg", priceDelta: 45 },
              { label: "5 kg", priceDelta: 180 },
            ],
          },
        ],
      },
      {
        cat: "Vegetables",
        name: "Spinach (1 bunch)",
        description: "Fresh spinach, picked the same day.",
        price: 25,
        rating: 4.7,
        badges: ["Fresh"],
        images: [
          "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=800",
        ],
      },
      {
        cat: "Fruits",
        name: "Bananas (1 dozen)",
        description: "Naturally ripened bananas.",
        price: 60,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=800",
        ],
      },
      {
        cat: "Fruits",
        name: "Apples (1 kg)",
        description: "Crisp red apples.",
        price: 180,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=800",
        ],
        variants: [
          {
            name: "Weight",
            options: [
              { label: "1 kg", priceDelta: 0 },
              { label: "2 kg", priceDelta: 180 },
              { label: "5 kg", priceDelta: 720 },
            ],
          },
        ],
      },
      {
        cat: "Fruits",
        name: "Mangoes (1 kg)",
        description: "Sweet seasonal mangoes.",
        price: 150,
        rating: 4.7,
        badges: ["Seasonal"],
        images: [
          "https://images.unsplash.com/photo-1553279768-865429fa0078?w=800",
        ],
        variants: [
          {
            name: "Weight",
            options: [
              { label: "1 kg", priceDelta: 0 },
              { label: "2 kg", priceDelta: 150 },
              { label: "5 kg", priceDelta: 600 },
            ],
          },
        ],
      },
      {
        cat: "Fruits",
        name: "Seasonal Fruit Basket",
        description: "A mix of the best fruit of the week.",
        price: 399,
        rating: 4.7,
        badges: ["Popular"],
        images: [
          "https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=800",
        ],
      },
    ],
  },
};
