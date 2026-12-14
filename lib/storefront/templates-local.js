/*
 * Fitness, accommodation and local service store types.
 * Merged into TEMPLATES by lib/storefront/templates.js.
 */
export const LOCAL_TEMPLATES = {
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
};
