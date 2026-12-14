/*
 * Florist, ice cream, coworking and stationery store types.
 * Merged into TEMPLATES by lib/storefront/templates.js.
 */
export const SPECIALTY_TEMPLATES = {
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
