/*
 * Retail, lifestyle, beauty and personal care store types.
 * Merged into TEMPLATES by lib/storefront/templates.js.
 */
export const RETAIL_TEMPLATES = {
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
};
