/*
 * Local shop, gift, home decor and stationery pages.
 * Merged into industryLandingPages by lib/marketing/industry-landing-data.js.
 */
import { buildIndustry } from "@/lib/marketing/industry-landing-build";

export const RETAIL_PAGES = {
  "local-shop": buildIndustry({
    slug: "local-shop",
    mode: "enquiry",
    badge: "A shareable storefront for local shops",
    title: "Your local shop.",
    titleAccent: "Online for your neighbourhood.",
    description:
      "Put products, prices and stock updates online in minutes. Customers check what is available before they call and send structured orders to your WhatsApp.",
    primaryCta: "Create my shop website",
    hero: {
      businessName: "Sharma General Store",
      businessTagline: "Everyday essentials",
      categories: ["🛒 Groceries", "🧼 Household", "🎁 Gifting"],
      products: [
        {
          name: "Monthly Grocery Bundle",
          price: "₹1,499",
          image:
            "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400",
        },
        {
          name: "Fresh Produce Box",
          price: "₹499",
          image:
            "https://images.unsplash.com/photo-1610348725531-843dff563e2c?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80",
      floatingMessage: {
        title: "New enquiry · just now",
        item: "🛒 Grocery Bundle × 1",
        detail: "Pickup today · ₹1,499",
      },
    },
    marquee: [
      { icon: "🛍️", label: "General stores" },
      { icon: "🥬", label: "Kirana shops" },
      { icon: "🧴", label: "Cosmetic stores" },
      { icon: "📚", label: "Book shops" },
      { icon: "🧸", label: "Toy stores" },
      { icon: "🔧", label: "Hardware stores" },
    ],
    cta: {
      emoji: "🛍️",
      title: "Put your local shop online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my shop website",
    },
  }),

  "medical-shop": buildIndustry({
    slug: "medical-shop",
    mode: "enquiry",
    badge: "A shareable storefront for medical shops",
    title: "Your medical shop.",
    titleAccent: "Online for your neighbourhood.",
    description:
      "List health, wellness and personal-care products with prices and pack sizes. Customers send complete orders to your WhatsApp, and your pharmacist checks every prescription before dispensing.",
    primaryCta: "Create my pharmacy website",
    hero: {
      businessName: "CarePlus Pharmacy",
      businessTagline: "Health & wellness essentials",
      categories: ["💊 Wellness", "👶 Baby Care", "🩹 First Aid"],
      products: [
        {
          name: "Multivitamin (60 tablets)",
          price: "₹449",
          image:
            "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400",
        },
        {
          name: "Digital Thermometer",
          price: "₹249",
          image:
            "https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1631549916768-4119b2e5f926?w=600&q=80",
      floatingMessage: {
        title: "New enquiry · just now",
        item: "💊 Multivitamin × 1",
        detail: "Home delivery · ₹449",
      },
    },
    marquee: [
      { icon: "💊", label: "Medical shops" },
      { icon: "🏥", label: "Pharmacies" },
      { icon: "🌿", label: "Wellness stores" },
      { icon: "👶", label: "Baby care" },
      { icon: "🩺", label: "Health devices" },
      { icon: "🧴", label: "Personal care" },
    ],
    cta: {
      emoji: "💊",
      title: "Put your medical shop online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my pharmacy website",
    },
  }),

  "gift-shop": buildIndustry({
    slug: "gift-shop",
    mode: "order",
    badge: "Festive and hamper ordering for gift shops",
    title: "Your gift shop.",
    titleAccent: "Online for every occasion.",
    description:
      "Show hampers, wraps and festive collections with prices. Capture gift notes and delivery dates before the order reaches your WhatsApp.",
    primaryCta: "Create my gift shop website",
    hero: {
      businessName: "Wrap & Ribbons",
      businessTagline: "Gifts for every occasion",
      categories: ["🎁 Hampers", "🎈 Balloons", "🎀 Wrapping"],
      products: [
        {
          name: "Festive Gift Hamper",
          price: "₹999",
          image:
            "https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=400",
        },
        {
          name: "Gift Box (Medium)",
          price: "₹499",
          image:
            "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "🎁 Festive Hamper × 1",
        detail: "Gift note added · ₹999",
      },
    },
    marquee: [
      { icon: "🎁", label: "Gift shops" },
      { icon: "🎄", label: "Festive hampers" },
      { icon: "🎈", label: "Party supplies" },
      { icon: "🧸", label: "Toy shops" },
      { icon: "🎂", label: "Celebration gifts" },
      { icon: "💌", label: "Gift cards" },
    ],
    cta: {
      emoji: "🎁",
      title: "Start taking gift orders online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my gift shop website",
    },
  }),

  "home-decor": buildIndustry({
    slug: "home-decor",
    mode: "enquiry",
    badge: "An online catalogue for home decor stores",
    title: "Your decor store.",
    titleAccent: "Online and ready to inspire.",
    description:
      "Show furniture, decor and furnishings with photos, sizes and prices. Enquiries arrive on WhatsApp referencing the exact product.",
    primaryCta: "Create my decor website",
    hero: {
      businessName: "Nest & Nook",
      businessTagline: "Home decor & accents",
      categories: ["🕯️ Decor", "🪴 Planters", "🖼️ Wall art"],
      products: [
        {
          name: "Ceramic Vase",
          price: "₹899",
          image:
            "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=400",
        },
        {
          name: "Wooden Wall Shelf",
          price: "₹1,299",
          image:
            "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=600&q=80",
      floatingMessage: {
        title: "New enquiry · just now",
        item: "🕯️ Ceramic Vase",
        detail: "In stock · ₹899",
      },
    },
    marquee: [
      { icon: "🕯️", label: "Home decor" },
      { icon: "🪴", label: "Planters" },
      { icon: "🛋️", label: "Furniture" },
      { icon: "🖼️", label: "Wall art" },
      { icon: "💡", label: "Lighting" },
      { icon: "🛏️", label: "Furnishings" },
    ],
    cta: {
      emoji: "🕯️",
      title: "Give your decor store a storefront.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my decor website",
    },
  }),

  stationery: buildIndustry({
    slug: "stationery",
    mode: "enquiry",
    badge: "Online catalogue for stationery and gift stores",
    title: "Your stationery shop.",
    titleAccent: "Online for school and gifting.",
    description:
      "List notebooks, supplies and gift ranges online with prices. Orders and stock enquiries come through WhatsApp before customers visit.",
    primaryCta: "Create my stationery website",
    hero: {
      businessName: "Paper Lane",
      businessTagline: "Stationery & gifting",
      categories: ["📓 Notebooks", "✒️ Pens", "🎁 Gifting"],
      products: [
        {
          name: "Class Notebook Pack",
          price: "₹120",
          image:
            "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=400",
        },
        {
          name: "Fountain Pen",
          price: "₹450",
          image:
            "https://images.unsplash.com/photo-1517842645767-c639042777db?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=600&q=80",
      floatingMessage: {
        title: "New enquiry · just now",
        item: "📓 Notebook Pack × 5",
        detail: "Ready for pickup · ₹600",
      },
    },
    marquee: [
      { icon: "📓", label: "Stationery shops" },
      { icon: "✒️", label: "Pen stores" },
      { icon: "🎓", label: "School supplies" },
      { icon: "🖨️", label: "Office supplies" },
      { icon: "🎁", label: "Gift stores" },
      { icon: "📚", label: "Book shops" },
    ],
    cta: {
      emoji: "📓",
      title: "Put your stationery shop online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my stationery website",
    },
  }),
};
