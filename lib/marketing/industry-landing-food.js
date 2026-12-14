/*
 * Café, tiffin, cloud kitchen, ice cream and florist pages.
 * Merged into industryLandingPages by lib/marketing/industry-landing-data.js.
 */
import { buildIndustry } from "@/lib/marketing/industry-landing-build";

export const FOOD_PAGES = {
  cafe: buildIndustry({
    slug: "cafe",
    mode: "order",
    badge: "Online ordering for cafés and coffee shops",
    title: "Your café.",
    titleAccent: "Online and ready to serve.",
    description:
      "Show your menu, coffees and bakes online. Customers order ahead for pickup or request a table - and it lands on your WhatsApp.",
    primaryCta: "Create my café website",
    hero: {
      businessName: "Bean & Brew",
      businessTagline: "Coffee, bakes & bites",
      categories: ["☕ Coffee", "🥐 Bakes", "🥪 Bites"],
      products: [
        {
          name: "Cappuccino",
          price: "₹160",
          image:
            "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400",
        },
        {
          name: "Butter Croissant",
          price: "₹120",
          image:
            "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "☕ Cappuccino × 2",
        detail: "Pickup in 15 min · ₹320",
      },
    },
    marquee: [
      { icon: "☕", label: "Cafés" },
      { icon: "🫖", label: "Tea rooms" },
      { icon: "🍰", label: "Dessert cafés" },
      { icon: "🥐", label: "Bakeries" },
      { icon: "🧋", label: "Juice bars" },
      { icon: "🍳", label: "Brunch spots" },
    ],
    cta: {
      emoji: "☕",
      title: "Put your café online today.",
      description: "Free forever plan. No credit card. Start with your menu.",
      button: "Create my café website",
    },
  }),

  "tiffin-service": buildIndustry({
    slug: "tiffin-service",
    mode: "order",
    badge: "Weekly menus and subscriptions for tiffin services",
    title: "Your tiffin service.",
    titleAccent: "Online and taking subscriptions.",
    description:
      "Publish weekly menus, let customers pick plans, days and add-ons, and receive complete tiffin orders on WhatsApp with address and timing included.",
    primaryCta: "Create my tiffin website",
    hero: {
      businessName: "Ghar Ka Khana",
      businessTagline: "Home-style tiffins",
      categories: ["🍛 Veg thali", "🥗 Diet plans", "🍲 Weekly plans"],
      products: [
        {
          name: "Veg Thali (Weekday)",
          price: "₹99/meal",
          image:
            "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=400",
        },
        {
          name: "Jain Thali (Weekday)",
          price: "₹119/meal",
          image:
            "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=600&q=80",
      floatingMessage: {
        title: "New subscription · just now",
        item: "🥗 Diet plan · 5 days",
        detail: "Mon–Fri · ₹495",
      },
    },
    marquee: [
      { icon: "🍱", label: "Tiffin services" },
      { icon: "🍛", label: "Home kitchens" },
      { icon: "🥗", label: "Diet plans" },
      { icon: "🍚", label: "Lunch boxes" },
      { icon: "🪔", label: "Sattvic food" },
      { icon: "🚚", label: "Monthly subscriptions" },
    ],
    cta: {
      emoji: "🍱",
      title: "Start taking tiffin orders online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my tiffin website",
    },
  }),

  "cloud-kitchen": buildIndustry({
    slug: "cloud-kitchen",
    mode: "order",
    badge: "Commission-free direct ordering for cloud kitchens",
    title: "Your cloud kitchen.",
    titleAccent: "Online with direct orders.",
    description:
      "Run a delivery-only kitchen with your own ordering link. Share it on listings and social media, take orders on WhatsApp and keep your margins.",
    primaryCta: "Create my kitchen website",
    hero: {
      businessName: "Cloud Cravings",
      businessTagline: "Delivery-only kitchen",
      categories: ["🍕 Pizza", "🍜 Chinese", "🍛 Biryani"],
      products: [
        {
          name: "Farmhouse Pizza",
          price: "₹349",
          image:
            "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400",
        },
        {
          name: "Hakka Noodles",
          price: "₹199",
          image:
            "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "🍕 Farmhouse Pizza × 1",
        detail: "Delivery · ₹349",
      },
    },
    marquee: [
      { icon: "🍕", label: "Pizzerias" },
      { icon: "🍜", label: "Chinese kitchens" },
      { icon: "🍛", label: "Biryani corners" },
      { icon: "🍔", label: "Burger kitchens" },
      { icon: "🥡", label: "Takeaway only" },
      { icon: "📦", label: "Delivery brands" },
    ],
    cta: {
      emoji: "🍕",
      title: "Take your first direct order.",
      description: "Free forever plan. No commission on every delivery.",
      button: "Create my kitchen website",
    },
  }),

  "ice-cream": buildIndustry({
    slug: "ice-cream",
    mode: "order",
    badge: "Pre-orders and flavour lists for ice cream parlours",
    title: "Your ice cream shop.",
    titleAccent: "Online with today's flavours.",
    description:
      "Keep flavours, tubs and party pre-orders updated online. Customers see what is in stock today and send complete orders to your WhatsApp.",
    primaryCta: "Create my ice cream website",
    hero: {
      businessName: "Scoop House",
      businessTagline: "Flavours & tubs",
      categories: ["🍨 Scoops", "🍨 Tubs", "🥤 Shakes"],
      products: [
        {
          name: "Alphonso Mango",
          price: "₹120",
          image:
            "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=400",
        },
        {
          name: "Choco Chip Tub (1L)",
          price: "₹499",
          image:
            "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1501443762994-82bd5dace89a?w=600&q=80",
      floatingMessage: {
        title: "New pre-order · just now",
        item: "🍨 Party tub × 3",
        detail: "Saturday pickup · ₹1,497",
      },
    },
    marquee: [
      { icon: "🍦", label: "Ice cream parlours" },
      { icon: "🍨", label: "Kulfis" },
      { icon: "🥤", label: "Milkshake bars" },
      { icon: "🎂", label: "Ice cream cakes" },
      { icon: "📦", label: "Party tubs" },
      { icon: "☀️", label: "Summer specials" },
    ],
    cta: {
      emoji: "🍦",
      title: "Start taking ice cream pre-orders.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my ice cream website",
    },
  }),

  florist: buildIndustry({
    slug: "florist",
    mode: "order",
    badge: "Occasion-based flower ordering for florists",
    title: "Your flower shop.",
    titleAccent: "Online and ready to deliver.",
    description:
      "Show bouquets and arrangements with prices, capture the occasion, recipient and delivery time, and get complete flower orders on WhatsApp.",
    primaryCta: "Create my florist website",
    hero: {
      businessName: "Petal & Stem",
      businessTagline: "Fresh flowers daily",
      categories: ["💐 Bouquets", "🌹 Roses", "🌼 Gifting"],
      products: [
        {
          name: "Rose Bouquet",
          price: "₹599",
          image:
            "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=400",
        },
        {
          name: "Mixed Season Flowers",
          price: "₹799",
          image:
            "https://images.unsplash.com/photo-1526047932273-341f2a7631f9?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "💐 Rose Bouquet × 1",
        detail: "Delivery tomorrow · ₹599",
      },
    },
    marquee: [
      { icon: "🌸", label: "Florists" },
      { icon: "💐", label: "Bouquets" },
      { icon: "🌺", label: "Wedding flowers" },
      { icon: "🪔", label: "Puja flowers" },
      { icon: "🎁", label: "Gift hampers" },
      { icon: "🌿", label: "Plant shops" },
    ],
    cta: {
      emoji: "🌸",
      title: "Start taking flower orders online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my florist website",
    },
  }),
};
