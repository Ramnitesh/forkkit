// Shared template registry (INR pricing)
import { INDUSTRIES, getIndustry } from "./industries.js";

export const TEMPLATES = {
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

  // ============ Retail & Lifestyle ============
  retail: {
    label: "Retail & Lifestyle",
    labelKey: "retail",
    industryGroups: ["retail"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#4f46e5",
      accentColor: "#818cf8",
      bgTint: "#eef2ff",
      banner:
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=1600&q=80",
    },
    categories: [
      { name: "Clothing", icon: "👕" },
      { name: "Footwear", icon: "👟" },
      { name: "Accessories", icon: "🧣" },
      { name: "Home", icon: "🛋️" },
      { name: "Beauty", icon: "💄" },
    ],
    products: [
      {
        cat: "Clothing",
        name: "Cotton T-shirt",
        description: "Regular fit, 100% cotton.",
        price: 499,
        rating: 4.6,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1509641843414-b8f09f073f8c?w=800",
        ],
        variants: [
          {
            name: "Size",
            options: [
              { label: "S", priceDelta: 0 },
              { label: "M", priceDelta: 0 },
              { label: "L", priceDelta: 0 },
              { label: "XL", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Clothing",
        name: "Denim Jeans",
        description: "Classic fit jeans.",
        price: 1299,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1542272604-4df81e7369a7?w=800",
        ],
      },
      {
        cat: "Footwear",
        name: "Sneakers",
        description: "Lightweight running sneakers.",
        price: 1499,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1542291096-08146d874dcb?w=800",
        ],
      },
      {
        cat: "Accessories",
        name: "Leather Wallet",
        description: "Genuine leather, cardholder.",
        price: 899,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1560779796999-10084815c32e?w=800",
        ],
      },
      {
        cat: "Home",
        name: "Ceramic Vase",
        description: "Handcrafted ceramic vase.",
        price: 899,
        rating: 4.4,
        images: [
          "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800",
        ],
      },
      {
        cat: "Beauty",
        name: "Skincare Set",
        description: "Gentle daily skincare routine.",
        price: 1299,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1556228578-e0f1c1e3a32a?w=800",
        ],
      },
    ],
  },

  boutique: {
    label: "Boutique",
    labelKey: "boutique",
    industryGroups: ["retail"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#7c3aed",
      accentColor: "#ddd6fe",
      bgTint: "#faf5ff",
      banner:
        "https://images.unsplash.com/photo-1445205170230-053b83016050?w=1600&q=80",
    },
    categories: [
      { name: "Dresses", icon: "👗" },
      { name: "Bags", icon: "👜" },
      { name: "Accessories", icon: "💍" },
      { name: "Footwear", icon: "👗" },
    ],
    products: [
      {
        cat: "Dresses",
        name: "Floral Dress",
        description: "Floor-length floral maxi dress.",
        price: 1499,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1496747611176-843222e1e57c?w=800",
        ],
        variants: [
          {
            name: "Size",
            options: [
              { label: "S", priceDelta: 0 },
              { label: "M", priceDelta: 0 },
              { label: "L", priceDelta: 0 },
              { label: "XL", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Dresses",
        name: "Sundress",
        description: "Light, airy summer sundress.",
        price: 999,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1483985988355-763263750c9b?w=800",
        ],
      },
      {
        cat: "Bags",
        name: "Everyday Tote",
        description: "Structured cotton tote.",
        price: 899,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=800",
        ],
      },
      {
        cat: "Accessories",
        name: "Statement Earrings",
        description: "Handcrafted gold-effect earrings.",
        price: 499,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1515159135-988b2d532590?w=800",
        ],
      },
    ],
  },

  // ============ Beauty & Personal Care ============
  salon: {
    label: "Salon & Spa",
    labelKey: "salon",
    industryGroups: ["beauty"],
    isServiceTemplate: true,
    theme: {
      primaryColor: "#7e22ce",
      accentColor: "#e9d5ff",
      bgTint: "#faf5ff",
      banner:
        "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=1600&q=80",
    },
    categories: [
      { name: "Hair", icon: "💇" },
      { name: "Facial", icon: "✨" },
      { name: "Nails", icon: "💅" },
      { name: "Massage", icon: "💆" },
      { name: "Makeup", icon: "🎨" },
    ],
    products: [
      {
        cat: "Hair",
        name: "Haircut & Styling",
        description: "Professional haircut with styling.",
        price: 499,
        rating: 4.8,
        badges: ["Popular"],
        images: [
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=800",
        ],
        variants: [
          {
            name: "Service",
            options: [
              { label: "Men", priceDelta: 0 },
              { label: "Women", priceDelta: 300 },
            ],
          },
        ],
      },
      {
        cat: "Hair",
        name: "Hair Coloring",
        description: "Professional hair coloring with premium products.",
        price: 1499,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=800",
        ],
        variants: [
          {
            name: "Service",
            options: [
              { label: "Root touch-up", priceDelta: 0 },
              { label: "Global color", priceDelta: 1000 },
              { label: "Highlights", priceDelta: 1500 },
            ],
          },
        ],
      },
      {
        cat: "Facial",
        name: "Glow Facial",
        description: "Refreshing facial treatment.",
        price: 999,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=800",
        ],
      },
      {
        cat: "Nails",
        name: "Gel Nail Extensions",
        description: "Beautiful long-lasting gel nails.",
        price: 1499,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1610992015732-2449b76344bc?w=800",
        ],
        variants: [
          {
            name: "Style",
            options: [
              { label: "Classic", priceDelta: 0 },
              { label: "French", priceDelta: 300 },
              { label: "Premium art", priceDelta: 700 },
            ],
          },
        ],
      },
      {
        cat: "Massage",
        name: "Full Body Relaxation",
        description: "Full body relaxation massage.",
        price: 1999,
        rating: 4.9,
        images: [
          "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800",
        ],
        variants: [
          {
            name: "Duration",
            options: [
              { label: "60 minutes", priceDelta: 0 },
              { label: "90 minutes", priceDelta: 700 },
            ],
          },
        ],
      },
      {
        cat: "Makeup",
        name: "Bridal Makeup",
        description: "Complete bridal makeup.",
        price: 7999,
        rating: 5.0,
        badges: ["Premium"],
        images: [
          "https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?w=800",
        ],
      },
    ],
  },

  spa: {
    label: "Spa",
    labelKey: "spa",
    industryGroups: ["beauty"],
    isServiceTemplate: true,
    theme: {
      primaryColor: "#0f766e",
      accentColor: "#99f6e4",
      bgTint: "#f0fdfa",
      banner:
        "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=1600&q=80",
    },
    categories: [
      { name: "Massage", icon: "💆" },
      { name: "Facial", icon: "🌸" },
      { name: "Body", icon: "🛀" },
      { name: "Packages", icon: "🎁" },
    ],
    products: [
      {
        cat: "Massage",
        name: "Aroma Massage (60 min)",
        description: "Relaxing aromatherapy massage.",
        price: 1800,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800",
        ],
        variants: [
          {
            name: "Duration",
            options: [
              { label: "30 minutes", priceDelta: 0 },
              { label: "60 minutes", priceDelta: 300 },
            ],
          },
        ],
      },
      {
        cat: "Facial",
        name: "Facial (45 min)",
        description: "Deep-cleansing facial treatment.",
        price: 1200,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=800",
        ],
      },
      {
        cat: "Body",
        name: "Body Scrub & Wrap",
        description: "Exfoliating body wrap.",
        price: 1500,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1573408301185-940ca24c3c53?w=800",
        ],
      },
      {
        cat: "Packages",
        name: "Wellness Package",
        description: "Massage, facial and body wrap.",
        price: 3400,
        discountPrice: 3199,
        rating: 4.9,
        badges: ["Save 6%"],
        images: [
          "https://images.unsplash.com/photo-1560264229-3bcfd2239a21?w=800",
        ],
      },
    ],
  },

  // ============ Health & Fitness ============
  gym: {
    label: "Gym & Fitness",
    labelKey: "gym",
    industryGroups: ["health"],
    isServiceTemplate: true,
    theme: {
      primaryColor: "#dc2626",
      accentColor: "#fca5a5",
      bgTint: "#fff5f5",
      banner:
        "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=1600&q=80",
    },
    categories: [
      { name: "Strength", icon: "💪" },
      { name: "Cardio", icon: "🏃" },
      { name: "Classes", icon: "🧘" },
      { name: "Equipment", icon: "🏋️" },
    ],
    products: [
      {
        cat: "Strength",
        name: "Monthly Membership",
        description: "Unlimited access to the gym.",
        price: 1499,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=800",
        ],
      },
      {
        cat: "Strength",
        name: "Personal Training (1 hr)",
        description: "One-on-one training session.",
        price: 2500,
        rating: 4.9,
        images: [
          "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=800",
        ],
      },
      {
        cat: "Cardio",
        name: "Treadmill Session",
        description: "30-minute guided cardio session.",
        price: 300,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1538244709111-92b51a8fb380?w=800",
        ],
      },
      {
        cat: "Classes",
        name: "Yoga Class",
        description: "Flow and mobility class.",
        price: 400,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1545123797-5a455b2b14b1?w=800",
        ],
      },
      {
        cat: "Classes",
        name: "Spin Class",
        description: "High-intensity cycling class.",
        price: 350,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=800",
        ],
      },
      {
        cat: "Equipment",
        name: "Personal Training Package (10+)",
        description: "10 personalized training sessions.",
        price: 19999,
        rating: 4.9,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=800",
        ],
      },
    ],
  },

  // ============ Spaces & Accommodation ============
  hotel: {
    label: "Hotel & Stay",
    labelKey: "hotel",
    industryGroups: ["spaces"],
    isServiceTemplate: true,
    theme: {
      primaryColor: "#1e293b",
      accentColor: "#334155",
      bgTint: "#f8fafc",
      banner:
        "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1600&q=80",
    },
    categories: [
      { name: "Rooms", icon: "🛏️" },
      { name: "Suites", icon: "🏰" },
      { name: "Facilities", icon: "🍳" },
      { name: "Packages", icon: "🎁" },
    ],
    products: [
      {
        cat: "Rooms",
        name: "Standard Room",
        description: "Comfortable room with free Wi-Fi.",
        price: 2499,
        rating: 4.7,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800",
        ],
        variants: [
          {
            name: "Check-in",
            options: [
              { label: "11:00 AM", priceDelta: 0 },
              { label: "2:00 PM", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Rooms",
        name: "Deluxe Room",
        description: "Spacious room with city view.",
        price: 3499,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800",
        ],
      },
      {
        cat: "Suites",
        name: "Executive Suite",
        description: "Suite with separate living area.",
        price: 5999,
        rating: 4.9,
        badges: ["Premium"],
        images: [
          "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800",
        ],
      },
      {
        cat: "Facilities",
        name: "Gym Access",
        description: "24/7 access to fully-equipped gym.",
        price: 999,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=800",
        ],
      },
      {
        cat: "Facilities",
        name: "Spa & Wellness",
        description: "Access to full spa facilities.",
        price: 1999,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800",
        ],
      },
      {
        cat: "Packages",
        name: "Weekend Stay Package",
        description: "2-night stay with breakfast.",
        price: 9999,
        rating: 4.9,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1611923318368-e0a9b9dcf137?w=800",
        ],
      },
    ],
  },

  "guest-house": {
    label: "Guest house",
    labelKey: "guest_house",
    industryGroups: ["spaces"],
    isServiceTemplate: true,
    theme: {
      primaryColor: "#7c2d12",
      accentColor: "#f59e0b",
      bgTint: "#fffbeb",
      banner:
        "https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=1600&q=80",
    },
    categories: [
      { name: "Rooms", icon: "🛏️" },
      { name: "Meals", icon: "🍛" },
      { name: "Breakfast", icon: "🥐" },
      { name: "Activities", icon: "🎣" },
    ],
    products: [
      {
        cat: "Rooms",
        name: "Single Room",
        description: "Cozy private room.",
        price: 1499,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=800",
        ],
        variants: [
          {
            name: "Check-in",
            options: [
              { label: "3:00 PM", priceDelta: 0 },
              { label: "4:00 PM", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Rooms",
        name: "Double Room",
        description: "Room for two with private bath.",
        price: 2499,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800",
        ],
      },
      {
        cat: "Meals",
        name: "Thali Meal",
        description: "Home-style Indian thali.",
        price: 399,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800",
        ],
      },
      {
        cat: "Breakfast",
        name: "Continental Breakfast",
        description: "Assorted pastries and coffee.",
        price: 299,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800",
        ],
      },
    ],
  },

  // ============ Local Services ============
  local_services: {
    label: "Local Services",
    labelKey: "local_services",
    industryGroups: ["everyday"],
    isServiceTemplate: true,
    theme: {
      primaryColor: "#1d4ed8",
      accentColor: "#93c5fd",
      bgTint: "#eff6ff",
      banner:
        "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=1600&q=80",
    },
    categories: [
      { name: "Home", icon: "🏠" },
      { name: "Repair", icon: "🔧" },
      { name: "Cleaning", icon: "🧹" },
      { name: "Beauty", icon: "💇" },
      { name: "Event", icon: "🎉" },
    ],
    products: [
      {
        cat: "Home",
        name: "Home Cleaning",
        description: "Thorough home cleaning.",
        price: 1499,
        rating: 4.7,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800",
        ],
        variants: [
          {
            name: "Area",
            options: [
              { label: "1 BHK", priceDelta: 0 },
              { label: "2 BHK", priceDelta: 0 },
              { label: "3 BHK", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Repair",
        name: "Appliance Repair",
        description: "Diagnostic and repair service.",
        price: 599,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800",
        ],
      },
      {
        cat: "Cleaning",
        name: "Window Cleaning",
        description: "Professional window cleaning.",
        price: 999,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800",
        ],
      },
      {
        cat: "Beauty",
        name: "Haircut",
        description: "Professional haircut and styling.",
        price: 499,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=800",
        ],
      },
      {
        cat: "Event",
        name: "Event Decoration",
        description: "Theme-based event decoration.",
        price: 9999,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1517842645767-c639042777db?w=800",
        ],
      },
    ],
  },

  // ============ Industry templates for storefront streaming ============
  florist: {
    label: "Florist",
    labelKey: "florist",
    industryGroups: ["retail"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#c2410c",
      accentColor: "#fed7aa",
      bgTint: "#fff7ed",
      banner:
        "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=1600&q=80",
    },
    categories: [
      { name: "Bouquets", icon: "💐" },
      { name: "Arrangements", icon: "🌹" },
      { name: "Occasions", icon: "🎉" },
      { name: "Plants", icon: "🌿" },
    ],
    products: [
      {
        cat: "Bouquets",
        name: "Rose Bouquet",
        description: "Classic Korean roses in a hand-tied bundle.",
        price: 599,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=800",
        ],
        variants: [
          {
            name: "Size",
            options: [
              { label: "Small", priceDelta: 0 },
              { label: "Medium", priceDelta: 0 },
              { label: "Large", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Arrangements",
        name: "Orchid Centerpiece",
        description: "Elegant phalaenopsis with greenery.",
        price: 1499,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1483985988355-763263750c9b?w=800",
        ],
      },
      {
        cat: "Occasions",
        name: "Wedding Bouquet",
        description: "Classic ivory bouquet for the big day.",
        price: 3499,
        rating: 4.9,
        badges: ["Premium"],
        images: [
          "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=800",
        ],
      },
      {
        cat: "Plants",
        name: "Snake Plant",
        description: "Low-maintenance air-purifying indoor plant.",
        price: 699,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1581291517400-767438cdc566?w=800",
        ],
      },
    ],
  },

  ice_cream: {
    label: "Ice cream parlour",
    labelKey: "ice_cream",
    industryGroups: ["food"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#f97316",
      accentColor: "#fdba74",
      bgTint: "#fff7ed",
      banner:
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=1600&q=80",
    },
    categories: [
      { name: "Scoops", icon: "🍦" },
      { name: "Tubs", icon: "🍨" },
      { name: "Shakes", icon: "🥤" },
      { name: "Party Tub", icon: "🎉" },
    ],
    products: [
      {
        cat: "Scoops",
        name: "Alphonso Mango",
        description: "Single-scoop mango delight.",
        price: 120,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800",
        ],
      },
      {
        cat: "Tubs",
        name: "Choco Chip Tub (1L)",
        description: "Family tub of chocolate chip ice cream.",
        price: 499,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800",
        ],
        variants: [
          {
            name: "Size",
            options: [
              { label: "0.5 L", priceDelta: 0 },
              { label: "1 L", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Shakes",
        name: "Strawberry Milkshake",
        description: "Thick, creamy strawberry shake.",
        price: 249,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1581291517400-767438cdc566?w=800",
        ],
      },
      {
        cat: "Party Tub",
        name: "Party tub (2L)",
        description: "2L party tub for 8–10 guests.",
        price: 899,
        rating: 4.9,
        badges: ["Save 10%"],
        images: [
          "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800",
        ],
      },
    ],
  },

  coworking: {
    label: "Coworking space",
    labelKey: "coworking",
    industryGroups: ["spaces"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#7c3aed",
      accentColor: "#ddd6fe",
      bgTint: "#faf5ff",
      banner:
        "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=1600&q=80",
    },
    categories: [
      { name: "Hot Desks", icon: "💼" },
      { name: "Cabins", icon: "🪑" },
      { name: "Meeting Rooms", icon: "🚪" },
      { name: "Day Passes", icon: "📅" },
    ],
    products: [
      {
        cat: "Hot Desks",
        name: "Hot Desk (Day Pass)",
        description: "Pay-per-day access to a dedicated hot desk.",
        price: 499,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=800",
        ],
      },
      {
        cat: "Cabins",
        name: "Dedicated Desk",
        description: "Private desk for a month with storage.",
        price: 6999,
        rating: 4.9,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=800",
        ],
      },
      {
        cat: "Meeting Rooms",
        name: "Meeting Room (2 hrs)",
        description: "Private room with video conferencing.",
        price: 999,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=800",
        ],
      },
      {
        cat: "Day Passes",
        name: "Day Pass (2 people)",
        description: "2 guest passes for a single day.",
        price: 399,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=800",
        ],
      },
    ],
  },

  stationery: {
    label: "Stationery shop",
    labelKey: "stationery",
    industryGroups: ["retail"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#1d4ed8",
      accentColor: "#93c5fd",
      bgTint: "#eff6ff",
      banner:
        "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=1600&q=80",
    },
    categories: [
      { name: "Notebooks", icon: "📓" },
      { name: "Pens", icon: "✒️" },
      { name: "Gift", icon: "🎁" },
      { name: "Office", icon: "🖨️" },
    ],
    products: [
      {
        cat: "Notebooks",
        name: "Class Notebook Pack",
        description: "A4 notebooks with ruled and plain pages.",
        price: 120,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800",
        ],
        variants: [
          {
            name: "Pack size",
            options: [
              { label: "12 pad", priceDelta: 0 },
              { label: "24 pad", priceDelta: 0 },
            ],
          },
        ],
      },
      {
        cat: "Pens",
        name: "Fountain Pen",
        description: "Platinum prefect fountain pen.",
        price: 450,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1514362545908-0a6b277f0d6c?w=800",
        ],
      },
      {
        cat: "Gift",
        name: "Desk Organiser",
        description: "Bamboo desk organiser with 3 compartments.",
        price: 399,
        rating: 4.8,
        badges: ["Bestseller"],
        images: [
          "https://images.unsplash.com/photo-1560343090-f0409e92791a?w=800",
        ],
      },
      {
        cat: "Office",
        name: "Printer Paper (500 sheets)",
        description: "A4 multipurpose paper, 75 gsm.",
        price: 599,
        rating: 4.5,
        images: [
          "https://images.unsplash.com/photo-1560472354-b624a007e7b6?w=800",
        ],
      },
    ],
  },

  florist_shop: {
    label: "Florist shop",
    labelKey: "florist_shop",
    industryGroups: ["retail"],
    isServiceTemplate: false,
    theme: {
      primaryColor: "#e11d48",
      accentColor: "#fbcfe8",
      bgTint: "#fff1f2",
      banner:
        "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=1600&q=80",
    },
    categories: [
      { name: "Bouquets", icon: "💐" },
      { name: "Event Arrangements", icon: "🎊" },
      { name: "House Plants", icon: "🪴" },
      { name: "Gift Hampers", icon: "🎁" },
    ],
    products: [
      {
        cat: "Bouquets",
        name: "Sunflower Bouquet",
        description: "Bold sunflowers in a rustic wrap.",
        price: 799,
        rating: 4.8,
        images: [
          "https://images.unsplash.com/photo-1483985988355-763263750c9b?w=800",
        ],
      },
      {
        cat: "Event Arrangements",
        name: "Table Centre", 
        description: "Round floral centrepiece for dining tables.",
        price: 1999,
        rating: 4.7,
        images: [
          "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=800",
        ],
      },
      {
        cat: "House Plants",
        name: "Pothos Vine",
        description: "Trailing pothos in a woven planter.",
        price: 599,
        rating: 4.6,
        images: [
          "https://images.unsplash.com/photo-1611162616475-ff873281444d?w=800",
        ],
      },
      {
        cat: "Gift Hampers",
        name: "Coffee & Tea hamper",
        description: "Assorted local beans and loose leaf tea.",
        price: 1499,
        rating: 4.9,
        images: [
          "https://images.unsplash.com/photo-1509722747891-e41d4542eff2?w=800",
        ],
      },
    ],
  },
};

export const ALLOWED_TEMPLATES = [
  "restaurant",
  "cafe",
  "bakery",
  "salon",
  "spa",
  "tiffin",
  "cloud_kitchen",
  "fresh_market",
  "retail",
  "boutique",
  "hotel",
  "guest_house",
  "local_services",
  "gym",
  "florist",
  "ice_cream",
  "coworking",
  "stationery",
  "florist_shop",
  "pet_grooming",
  "laundry",
];

TEMPLATES.cafe = TEMPLATES.restaurant;
TEMPLATES.spa = TEMPLATES.salon;

// ==================== Pet Grooming ====================
TEMPLATES.pet_grooming = {
  label: "Pet Grooming",
  labelKey: "pet_grooming",
  industryGroups: ["health"],
  isServiceTemplate: true,
  theme: {
    primaryColor: "#7c2d12",
    accentColor: "#f59e0b",
    bgTint: "#fffbeb",
    banner:
      "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=1600&q=80",
  },
  categories: [
    { name: "Bath & Wash", icon: "🛁" },
    { name: "Grooming & Trimming", icon: "✂️" },
    { name: "Nail Care", icon: "💅" },
    { name: "Ear & Teeth", icon: "🦷" },
    { name: "Spa & Add-ons", icon: "✨" },
    { name: "Packages", icon: "🎁" },
  ],
  products: [
    {
      cat: "Bath & Wash",
      name: "Bath & Brush",
      description: "Gentle bath, blow dry and brushing.",
      price: 499,
      rating: 4.8,
      badges: ["Popular"],
      images: [
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800",
      ],
      variants: [
        {
          name: "Size",
          options: [
            { label: "Small", priceDelta: 0 },
            { label: "Medium", priceDelta: 100 },
            { label: "Large", priceDelta: 200 },
          ],
        },
      ],
    },
    {
      cat: "Grooming & Trimming",
      name: "Full Grooming",
      description: "Complete grooming with haircut, bath, nails and ears.",
      price: 1299,
      rating: 4.9,
      badges: ["Bestseller"],
      images: [
        "https://images.unsplash.com/photo-1518717758536-85ae29035b6d?w=800",
      ],
      variants: [
        {
          name: "Size",
          options: [
            { label: "Small", priceDelta: 0 },
            { label: "Medium", priceDelta: 200 },
            { label: "Large", priceDelta: 400 },
          ],
        },
      ],
    },
    {
      cat: "Grooming & Trimming",
      name: "Breed Cut",
      description: "Custom breed-specific grooming and styling.",
      price: 1499,
      rating: 4.9,
      images: [
        "https://images.unsplash.com/photo-1551717743-49959800b1f6?w=800",
      ],
    },
    {
      cat: "Nail Care",
      name: "Nail Trim",
      description: "Safe nail trimming and filing.",
      price: 199,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1561037404-61cd46aa615b?w=800",
      ],
    },
    {
      cat: "Nail Care",
      name: "Nail Grinding",
      description: "Professional nail grinding for smooth finish.",
      price: 299,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1551717743-49959800b1f6?w=800",
      ],
    },
    {
      cat: "Ear & Teeth",
      name: "Ear Cleaning",
      description: "Gentle ear cleaning to remove dirt and wax.",
      price: 249,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800",
      ],
    },
    {
      cat: "Ear & Teeth",
      name: "Teeth Cleaning",
      description: "Dental care to maintain oral hygiene.",
      price: 399,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800",
      ],
    },
    {
      cat: "Spa & Add-ons",
      name: "Flea & Tick Treatment",
      description: "Safe and effective flea and tick treatment.",
      price: 599,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800",
      ],
    },
    {
      cat: "Spa & Add-ons",
      name: "De-shedding Treatment",
      description: "Reduces shedding and promotes healthy coat.",
      price: 699,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800",
      ],
    },
    {
      cat: "Packages",
      name: "Complete Spa Package",
      description: "Bath, grooming, nails, ears, teeth and spa treatment.",
      price: 1999,
      discountPrice: 1799,
      rating: 5.0,
      badges: ["Save 10%"],
      images: [
        "https://images.unsplash.com/photo-1518717758536-85ae29035b6d?w=800",
      ],
    },
  ],
};

// ==================== Laundry ====================
TEMPLATES.laundry = {
  label: "Laundry & Dry Cleaning",
  labelKey: "laundry",
  industryGroups: ["everyday"],
  isServiceTemplate: true,
  theme: {
    primaryColor: "#15803d",
    accentColor: "#86efac",
    bgTint: "#f0fdf4",
    banner:
      "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=1600&q=80",
  },
  categories: [
    { name: "Wash & Fold", icon: "👕" },
    { name: "Dry Cleaning", icon: "🧥" },
    { name: "Ironing", icon: "🧺" },
    { name: "Shoes & Bags", icon: "👟" },
    { name: "Home Linen", icon: "🛏️" },
    { name: "Packages", icon: "📦" },
  ],
  products: [
    {
      cat: "Wash & Fold",
      name: "Wash & Fold (per kg)",
      description: "Washing, drying and folding of everyday clothes.",
      price: 49,
      rating: 4.8,
      badges: ["Popular"],
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
      variants: [
        {
          name: "Weight",
          options: [
            { label: "Up to 3 kg", priceDelta: 0 },
            { label: "3-5 kg", priceDelta: 49 },
            { label: "5-10 kg", priceDelta: 149 },
          ],
        },
      ],
    },
    {
      cat: "Dry Cleaning",
      name: "Shirt Dry Clean",
      description: "Professional dry cleaning for shirts.",
      price: 149,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
    },
    {
      cat: "Dry Cleaning",
      name: "Suit/Blazer Dry Clean",
      description: "Premium dry cleaning for suits and blazers.",
      price: 399,
      rating: 4.9,
      images: [
        "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?w=800",
      ],
    },
    {
      cat: "Ironing",
      name: "Ironing (per piece)",
      description: "Crisp ironing for your garments.",
      price: 29,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
    },
    {
      cat: "Shoes & Bags",
      name: "Shoe Cleaning",
      description: "Deep cleaning and restoration for shoes.",
      price: 299,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=800",
      ],
    },
    {
      cat: "Home Linen",
      name: "Bedsheet Cleaning",
      description: "Washing and ironing of bedsheets and covers.",
      price: 199,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=800",
      ],
    },
    {
      cat: "Packages",
      name: "Weekly Laundry Package",
      description: "Regular weekly pickup and delivery service.",
      price: 999,
      discountPrice: 899,
      rating: 4.9,
      badges: ["Save 10%"],
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
    },
  ],
};

export function buildStarter(template) {
  return TEMPLATES[template] || TEMPLATES.bakery;
}

// ---- industry <-> template mapping (for signup and storefront templating) ----

/** Map an industry slug to the best-matching template slug for signup defaults. */
export function getTemplateForIndustry(industrySlug) {
  const map = {
    // Food & Beverage
    bakery: "bakery",
    restaurant: "restaurant",
    cafe: "cafe",
    "tiffin-service": "tiffin",
    "cloud-kitchen": "cloud_kitchen",
    "ice-cream": "ice_cream",
    // Retail & Lifestyle
    florist: "florist",
    boutique: "boutique",
    "local-shop": "retail",
    "gift-shop": "retail",
    "home-decor": "retail",
    stationery: "stationery",
    "florist-shop": "florist_shop",
    // Beauty & Personal Care
    salon: "salon",
    spa: "spa",
    // Health & Fitness
    "pet-grooming": "pet_grooming",
    gym: "gym",
    // Spaces & Accommodation
    hotel: "hotel",
    "guest-house": "guest_house",
    coworking: "coworking",
    // Local Services & Everyday
    laundry: "laundry",
    // Free-text "Other" choice - a neutral catalogue template.
    other: "retail",
  };
  return map[industrySlug] || null;
}

/** Get the list of industries (by slug) that map to a given template. */
export function getIndustriesForTemplate(templateSlug) {
  const industries = [];
  for (const industry of INDUSTRIES) {
    const mapped = getTemplateForIndustry(industry.slug);
    if (mapped === templateSlug) {
      industries.push(industry.slug);
    }
  }
  return industries;
}

/** Human-readable label for the industry behind a template (for signup UI). */
export function getIndustryLabelForTemplate(templateSlug) {
  const industries = getIndustriesForTemplate(templateSlug);
  if (industries.length) {
    const primary = industries[0];
    const industry = getIndustry(primary);
    if (industry) return industry.label;
  }
  return getTemplateLabel(templateSlug);
}

/** Human-readable business type label for a template slug. */
export function getTemplateLabel(template) {
  const key = String(template || "").toLowerCase().trim();

  const labels = {
    bakery: "Bakery",
    home_baker: "Home baker",
    tiffin: "Tiffin service",
    cloud_kitchen: "Cloud kitchen",
    restaurant: "Restaurant",
    cafe: "Café",
    fresh_market: "Fruits & Vegetables",
    retail: "Retail & Lifestyle",
    boutique: "Boutique",
    salon: "Salon & Spa",
    spa: "Spa",
    hotel: "Hotel & Stay",
    guest_house: "Guest house",
    local_services: "Local Services",
    gym: "Gym & Fitness",
    florist: "Florist",
    "ice_cream": "Ice cream parlour",
    coworking: "Coworking space",
    stationery: "Stationery shop",
    florist_shop: "Florist shop",
    pet_grooming: "Pet Grooming",
    laundry: "Laundry & Dry Cleaning",
  };

  if (labels[key]) return labels[key];

  if (!key) return "General";

  return key
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
