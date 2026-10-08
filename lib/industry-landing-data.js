import {
  ArrowRight,
  CalendarDays,
  MessageCircle,
  Rocket,
  Shield,
  ShoppingBag,
  Store,
  Users,
  Zap,
} from "lucide-react";
import { getIndustry, relatedIndustryLinks } from "@/lib/industries";

/*
 * Ordering model used to pick default steps, WhatsApp copy and FAQs.
 */
const MODES = {
  home: "order",
  bakery: "order",
  restaurant: "order",
  cafe: "order",
  "tiffin-service": "order",
  "cloud-kitchen": "order",
  "ice-cream": "order",
  florist: "order",
  laundry: "order",
  boutique: "enquiry",
  "local-shop": "enquiry",
  "gift-shop": "order",
  "home-decor": "enquiry",
  stationery: "enquiry",
  salon: "booking",
  spa: "booking",
  "pet-grooming": "booking",
  gym: "booking",
  coworking: "booking",
  hotel: "booking",
  "guest-house": "booking",
};

/*
 * Singular noun used to build readable sentences and FAQs.
 */
export const INDUSTRY_NOUNS = {
  bakery: "bakery",
  restaurant: "restaurant",
  cafe: "café",
  "tiffin-service": "tiffin service",
  "cloud-kitchen": "cloud kitchen",
  "ice-cream": "ice cream parlour",
  florist: "florist",
  boutique: "boutique",
  "local-shop": "local shop",
  "gift-shop": "gift shop",
  "home-decor": "home decor shop",
  stationery: "stationery shop",
  salon: "salon",
  spa: "spa",
  "pet-grooming": "pet grooming studio",
  gym: "gym",
  coworking: "coworking space",
  laundry: "laundry",
  hotel: "hotel",
  "guest-house": "guest house",
};

export function getIndustryMode(slug) {
  return MODES[slug] || "order";
}

export function getIndustryNoun(slug) {
  return INDUSTRY_NOUNS[slug] || "business";
}

const MODE_STEPS = {
  order: {
    title: "From browsing to order,",
    titleAccent: "without the back-and-forth.",
    items: [
      {
        n: "01",
        icon: "Store",
        title: "Add your products",
        desc: "Photos, prices, options and availability.",
      },
      {
        n: "02",
        icon: "ShoppingBag",
        title: "Customers browse",
        desc: "A clean storefront they can share anywhere.",
      },
      {
        n: "03",
        icon: "Zap",
        title: "Share your link",
        desc: "Instagram, WhatsApp, QR code or anywhere else.",
      },
      {
        n: "04",
        icon: "MessageCircle",
        title: "Get complete orders",
        desc: "Confirm instead of asking the same questions.",
      },
    ],
  },
  booking: {
    title: "From discovery to booking,",
    titleAccent: "without the phone tag.",
    items: [
      {
        n: "01",
        icon: "Store",
        title: "Show your services",
        desc: "Services, prices, duration and details.",
      },
      {
        n: "02",
        icon: "CalendarDays",
        title: "Customers pick a time",
        desc: "Choose a date and an available slot.",
      },
      {
        n: "03",
        icon: "Shield",
        title: "Check availability",
        desc: "Reduce overlapping bookings and calls.",
      },
      {
        n: "04",
        icon: "MessageCircle",
        title: "Confirm on WhatsApp",
        desc: "Keep the conversation where you already work.",
      },
    ],
  },
  enquiry: {
    title: "From product discovery to enquiry,",
    titleAccent: "without the clutter.",
    items: [
      {
        n: "01",
        icon: "Store",
        title: "Build your catalogue",
        desc: "Photos, prices, sizes and variants.",
      },
      {
        n: "02",
        icon: "ShoppingBag",
        title: "Customers browse",
        desc: "A clean storefront they can share anywhere.",
      },
      {
        n: "03",
        icon: "Zap",
        title: "Capture the details",
        desc: "Reduce repetitive product questions.",
      },
      {
        n: "04",
        icon: "MessageCircle",
        title: "Continue on WhatsApp",
        desc: "Talk, confirm and close the sale.",
      },
    ],
  },
};

function priceSum(a, b) {
  const num = (value) =>
    parseInt(String(value).replace(/[^0-9]/g, ""), 10) || 0;
  return `₹${(num(a) + num(b)).toLocaleString("en-IN")}`;
}

function defaultMessage(mode, hero) {
  const first = hero.products[0];
  const second = hero.products[1];

  if (mode === "booking") {
    return `*New Booking — ${hero.businessName}*
Booking ID: BK8Q31

*Customer:* Priya Sharma
*Phone:* +91 98xxxx1234
*Service:* ${first.name}
*Date:* Sat, 20 Sep
*Time:* 5:00 PM

*Status:* Requested`;
  }

  if (mode === "enquiry") {
    return `*New Enquiry — ${hero.businessName}*

*Customer:* Neha Sharma
*Phone:* +91 98xxxx1234

*Product:* ${first.name}
*Price:* ${first.price}

*Message:* Is this available?`;
  }

  return `*New Order — ${hero.businessName}*
Order ID: 7K2M49

*Customer:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Mode:* 🚚 Delivery
*Scheduled:* Today, 6:00 PM

*Items:*
  • 1 × ${first.name} — ${first.price}
  • 1 × ${second.name} — ${second.price}

*Total:* ${priceSum(first.price, second.price)}`;
}

const MODE_WHATSAPP = {
  order: {
    title: "Orders arrive",
    titleAccent: "ready to confirm.",
    description:
      "Customers choose products and ordering details before the message is sent, so you receive a structured order instead of a chain of questions.",
    bullets: [
      "Customers see products and prices before messaging",
      "Capture delivery, pickup and custom details",
      "Fewer missed enquiries, cleaner order details",
    ],
  },
  booking: {
    title: "Booking requests arrive",
    titleAccent: "with the details you need.",
    description:
      "Customers select a service, date and preferred time before the request is sent. Your team gets the information in one place, ready to confirm.",
    bullets: [
      "Customers see services, prices and durations upfront",
      "Available slots help reduce overlapping bookings",
      "Confirmations stay on WhatsApp where you already work",
    ],
  },
  enquiry: {
    title: "Enquiries arrive",
    titleAccent: "with useful details.",
    description:
      "Customers browse the catalogue first and send the relevant product information into WhatsApp instead of starting from a blank message.",
    bullets: [
      "Show products, prices and variants upfront",
      "Make your storefront easy to share on social media",
      "Continue conversations and confirmations through WhatsApp",
    ],
  },
};

/*
 * Default FAQ per ordering mode — overridden by city pages or explicit
 * config when industry-specific questions are needed.
 */
export function defaultFaq(noun, mode) {
  const byMode = {
    order: [
      {
        q: `How do customers place orders on my ${noun} website?`,
        a: "Customers open your Indocia link, browse products with photos and prices, add items and send the order. It reaches your WhatsApp with customer details, items and delivery or pickup information already filled in — you simply reply to confirm.",
      },
      {
        q: `Can I share my ${noun} storefront on Instagram and Google?`,
        a: "Yes. Put the link in your Instagram bio, WhatsApp status and Google profile, or print it as a QR code on your counter. The same link opens on any phone browser.",
      },
    ],
    booking: [
      {
        q: `How do customers book on my ${noun} website?`,
        a: "Customers open your link, choose the service or room they want, pick a date and an available time, and send the request. It arrives on your WhatsApp with all the details — you reply to confirm the slot.",
      },
      {
        q: `Does the ${noun} booking system prevent double bookings?`,
        a: "Available slots are shown based on the schedule and availability you set, which helps avoid overlapping requests. You still have the final say and confirm every booking on WhatsApp.",
      },
    ],
    enquiry: [
      {
        q: `How do enquiries from my ${noun} website reach me?`,
        a: "Customers browse your catalogue, open the product they are interested in and send an enquiry. The message arrives on your WhatsApp with the product, price and options already referenced — no more guessing which item someone means.",
      },
      {
        q: `Can I show prices, sizes and variants on my ${noun} storefront?`,
        a: "Yes. Add photos, prices, sizes, colours and variants for every product. Customers see everything before they message you, which means fewer repetitive questions.",
      },
    ],
  };

  const items = [...(byMode[mode] || byMode.order), {
    q: `Is it free to create a ${noun} website with Indocia?`,
    a: "Yes. The free forever plan includes your storefront, catalogue or service list and WhatsApp orders or bookings. No credit card is required, and you can upgrade any time for extras like multiple outlets, staff logins and loyalty tools.",
  }];

  return {
    title: "Frequently asked questions",
    items,
  };
}

/*
 * Fills defaults so each industry config only specifies what is unique.
 */
function buildIndustry({
  slug,
  badge,
  title,
  titleAccent,
  description,
  primaryCta,
  hero,
  marquee,
  mode,
  steps,
  whatsapp,
  demos,
  cta,
  faq,
}) {
  const noun = getIndustryNoun(slug);

  return {
    slug,
    badge,
    title,
    titleAccent,
    description,
    primaryCta,
    primaryHref: `/signup?industry=${slug}`,
    secondaryCta: "See how it works",
    secondaryHref: "#features",

    hero,
    marquee,

    steps: steps || {
      title: MODE_STEPS[mode].title,
      titleAccent: MODE_STEPS[mode].titleAccent,
      items: MODE_STEPS[mode].items,
    },

    whatsapp: whatsapp || {
      title: MODE_WHATSAPP[mode].title,
      titleAccent: MODE_WHATSAPP[mode].titleAccent,
      description: MODE_WHATSAPP[mode].description,
      bullets: MODE_WHATSAPP[mode].bullets,
      message: defaultMessage(mode, hero),
    },

    demos: demos || {
      title: `See a ${noun} website in action.`,
      description: "Real storefronts running on Indocia right now.",
      emptyText: `${noun} demos are being prepared.`,
      limit: 4,
    },

    cta: cta || {
      emoji: "🚀",
      title: `Put your ${noun} online today.`,
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: primaryCta,
    },

    faq: faq || defaultFaq(noun, mode),

    footer: {
      title,
      titleAccent,
      description,
      businessTitle: "Explore Indocia",
    },
  };
}

/*
 * Single source of truth for marketing pages.
 *
 * Add/edit an industry here instead of duplicating the landing-page UI.
 */
export const industryLandingPages = {
  home: {
    slug: "home",
    badge: "India's simplest way to sell on WhatsApp",
    title: "Your business.",
    titleAccent: "Online in 60 seconds.",
    description:
      "Beautiful online storefronts for local businesses. Customers browse, order or book — and you stay connected through WhatsApp.",
    primaryCta: "Start free",
    primaryHref: "/signup",
    secondaryCta: "Live demos",
    secondaryHref: "#demos",

    hero: {
      businessName: "Royal Bakery",
      businessTagline: "Handcrafted cakes",
      categories: ["🎂 Cakes", "🥐 Pastries", "🍞 Breads"],
      products: [
        {
          name: "Chocolate Truffle",
          price: "₹1,199",
          image:
            "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=400",
        },
        {
          name: "Butter Croissant",
          price: "₹120",
          image:
            "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "🎂 Chocolate Truffle × 1",
        detail: "Deliver at 6 PM · ₹1,199",
      },
    },

    marquee: [
      { icon: "🎂", label: "Bakeries" },
      { icon: "🌸", label: "Florists" },
      { icon: "🍱", label: "Tiffin services" },
      { icon: "🎁", label: "Gift shops" },
      { icon: "☕", label: "Cafés" },
      { icon: "💼", label: "Coworking" },
      { icon: "🍕", label: "Cloud kitchens" },
      { icon: "👗", label: "Boutiques" },
    ],

    steps: {
      title: "From click to WhatsApp,",
      titleAccent: "effortlessly.",
      items: [
        {
          n: "01",
          icon: "Rocket",
          title: "Sign up",
          desc: "Pick your business type. Go live.",
        },
        {
          n: "02",
          icon: "Store",
          title: "Add products",
          desc: "Photos, prices, add-ons, variants.",
        },
        {
          n: "03",
          icon: "Zap",
          title: "Share your link",
          desc: "Instagram bio, WhatsApp, QR code.",
        },
        {
          n: "04",
          icon: "MessageCircle",
          title: "Get orders",
          desc: "Straight into your WhatsApp.",
        },
      ],
    },

    whatsapp: {
      title: "Every order arrives",
      titleAccent: "ready to confirm.",
      description:
        'No more asking "what size?" or "delivery time?". Every WhatsApp message includes the important details, so you can simply reply and confirm.',
      bullets: [
        "Keep using WhatsApp — no new app to learn",
        "Customers see prices, discounts and availability upfront",
        "Fewer missed enquiries, cleaner order details",
      ],
      message: `*New Order — Royal Bakery*
Order ID: 8A2F91

*Customer:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Address:* 12, Rose Lane, Bengaluru
*Mode:* 🚚 Delivery
*Scheduled:* Sat 6:00 PM
*Occasion:* Birthday
*Cake message:* Happy Bday Aarav!

*Items:*
  • 1 × Chocolate Truffle Cake
    (Size: 1 kg | Candles)
    — ₹1,199

*Total:* ₹1,199`,
    },

    demos: {
      title: "See it in action.",
      description: "Real storefronts running on Indocia right now.",
      emptyText: "Demo storefronts are being prepared.",
      limit: 999,
    },

    cta: {
      emoji: "🚀",
      title: "Your storefront. In 60 seconds.",
      description: "Free forever plan. No credit card. Cancel anytime.",
      button: "Create my storefront",
    },

    footer: {
      title: "Your business.",
      titleAccent: "Online in 60 seconds.",
      description:
        "Beautiful online storefronts for local businesses. Let customers browse your products, place orders and connect with you directly on WhatsApp.",
      businessTitle: "For businesses",
      businesses: [
        { href: "/bakery", icon: "🎂", label: "Bakeries" },
        { href: "/restaurant", icon: "☕", label: "Cafés & restaurants" },
        { href: "/salon", icon: "💇", label: "Salons & spas" },
        { href: "/hotel", icon: "🏨", label: "Hotels & stays" },
        { href: "/boutique", icon: "👗", label: "Boutiques" },
        { href: "#", icon: "🛍️", label: "Local shops" },
      ],
    },
  },

  salon: {
    slug: "salon",
    badge: "Salon appointment booking made simple",
    title: "Your salon.",
    titleAccent: "Online and ready for bookings.",
    description:
      "Show your services, let customers choose a convenient time, check availability and send appointment details through WhatsApp.",
    primaryCta: "Create my salon website",
    primaryHref: "/signup?industry=salon",
    secondaryCta: "See how it works",
    secondaryHref: "#features",

    hero: {
      businessName: "Glow Studio",
      businessTagline: "Beauty & grooming",
      categories: ["✂️ Hair", "💆 Facial", "💅 Nails"],
      products: [
        {
          name: "Haircut",
          price: "₹300",
          image:
            "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=400",
        },
        {
          name: "Hair Spa",
          price: "₹800",
          image:
            "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=600&q=80",
      floatingMessage: {
        title: "Appointment · confirmed",
        item: "✂️ Haircut · 5:30 PM",
        detail: "Today · Chair 1",
      },
    },

    marquee: [
      { icon: "✂️", label: "Hair salons" },
      { icon: "💆", label: "Spas" },
      { icon: "💅", label: "Nail salons" },
      { icon: "🧔", label: "Barbers" },
      { icon: "✨", label: "Beauty studios" },
      { icon: "👰", label: "Bridal studios" },
    ],

    steps: {
      title: "From discovery to appointment,",
      titleAccent: "without the back-and-forth.",
      items: [
        {
          n: "01",
          icon: "Store",
          title: "Show your services",
          desc: "Services, prices, duration and details.",
        },
        {
          n: "02",
          icon: "CalendarDays",
          title: "Customers choose",
          desc: "Pick a date and available time.",
        },
        {
          n: "03",
          icon: "Users",
          title: "Check availability",
          desc: "Avoid overlapping appointments and occupied resources.",
        },
        {
          n: "04",
          icon: "MessageCircle",
          title: "Confirm on WhatsApp",
          desc: "Keep the conversation where you already work.",
        },
      ],
    },

    whatsapp: {
      title: "Appointments arrive",
      titleAccent: "with the details you need.",
      description:
        "Customers can select a service, date and available time before sending the appointment. Your team gets the information in one place.",
      bullets: [
        "Customers can see service details before booking",
        "Availability helps reduce overlapping appointments",
        "Keep confirmations and customer conversations on WhatsApp",
      ],
      message: `*New Appointment — Glow Studio*
Booking ID: GS4K21

*Customer:* Priya Sharma
*Phone:* +91 98xxxx1234
*Service:* Haircut
*Date:* Sat, 20 Sep
*Time:* 5:30 PM
*Duration:* 30 min

*Status:* Requested`,
    },

    demos: {
      title: "See a salon website in action.",
      description: "A customer-friendly service and appointment experience.",
      emptyText: "Salon demos are being prepared.",
      limit: 4,
    },

    cta: {
      emoji: "✂️",
      title: "Give your salon a booking-ready website.",
      description: "Start free. Add services. Share your link.",
      button: "Create my salon website",
    },

    footer: {
      title: "Your salon.",
      titleAccent: "Online and ready for bookings.",
      description:
        "Show services, manage appointments and keep customer conversations connected through WhatsApp.",
      businessTitle: "Explore Indocia",
      businesses: [
        { href: "/", icon: "🏠", label: "Indocia homepage" },
        { href: "/restaurant", icon: "🍽️", label: "Restaurants" },
        { href: "/bakery", icon: "🎂", label: "Bakeries" },
        { href: "/hotel", icon: "🏨", label: "Hotels" },
        { href: "/boutique", icon: "👗", label: "Boutiques" },
      ],
    },
  },

  restaurant: {
    slug: "restaurant",
    badge: "Online ordering and table booking for restaurants",
    title: "Your restaurant.",
    titleAccent: "Online and ready for orders.",
    description:
      "Show your menu, accept WhatsApp orders, offer pickup or delivery, and let customers request a table without adding another app.",
    primaryCta: "Create my restaurant website",
    primaryHref: "/signup?industry=restaurant",
    secondaryCta: "See how it works",
    secondaryHref: "#features",

    hero: {
      businessName: "Sunrise Café",
      businessTagline: "Fresh food & coffee",
      categories: ["🍔 Food", "☕ Coffee", "🍰 Desserts"],
      products: [
        {
          name: "Paneer Burger",
          price: "₹249",
          image:
            "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400",
        },
        {
          name: "Cappuccino",
          price: "₹160",
          image:
            "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "🍔 Paneer Burger × 2",
        detail: "Pickup at 7:00 PM · ₹658",
      },
    },

    marquee: [
      { icon: "🍽️", label: "Restaurants" },
      { icon: "☕", label: "Cafés" },
      { icon: "🍕", label: "Cloud kitchens" },
      { icon: "🥡", label: "Takeaway" },
      { icon: "🍛", label: "Local eateries" },
      { icon: "🪑", label: "Table bookings" },
    ],

    steps: {
      title: "From menu to order,",
      titleAccent: "without the confusion.",
      items: [
        {
          n: "01",
          icon: "Rocket",
          title: "Create your menu",
          desc: "Add dishes, prices, photos and variants.",
        },
        {
          n: "02",
          icon: "Store",
          title: "Share your storefront",
          desc: "Use WhatsApp, Instagram, QR codes or your link.",
        },
        {
          n: "03",
          icon: "CalendarDays",
          title: "Accept bookings",
          desc: "Let customers request tables and check availability.",
        },
        {
          n: "04",
          icon: "MessageCircle",
          title: "Receive orders",
          desc: "Customer details arrive ready to confirm.",
        },
      ],
    },

    whatsapp: {
      title: "Your orders arrive",
      titleAccent: "ready to confirm.",
      description:
        "Customers choose their items and ordering details before sending the request. You receive a structured message instead of a chain of questions.",
      bullets: [
        "Digital menu with prices, variants and availability",
        "Pickup, delivery and dine-in order details",
        "Table bookings can use the same availability system",
      ],
      message: `*New Order — Sunrise Café*
Order ID: SC7P42

*Customer:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Mode:* 🚚 Delivery
*Scheduled:* Sat 7:00 PM

*Items:*
  • 2 × Paneer Burger — ₹498
  • 1 × Cappuccino — ₹160

*Total:* ₹658`,
    },

    demos: {
      title: "See a restaurant website in action.",
      description: "Digital menu, ordering and booking in one storefront.",
      emptyText: "Restaurant demos are being prepared.",
      limit: 4,
    },

    cta: {
      emoji: "🍽️",
      title: "Put your restaurant online today.",
      description: "Free forever plan. No credit card. Start with your menu.",
      button: "Create my restaurant website",
    },

    footer: {
      title: "Your restaurant.",
      titleAccent: "Online and ready for orders.",
      description:
        "Create a digital menu, accept WhatsApp orders and manage table bookings from one storefront.",
      businessTitle: "Explore Indocia",
      businesses: [
        { href: "/", icon: "🏠", label: "Indocia homepage" },
        { href: "/salon", icon: "✂️", label: "Salons" },
        { href: "/bakery", icon: "🎂", label: "Bakeries" },
        { href: "/hotel", icon: "🏨", label: "Hotels" },
        { href: "/boutique", icon: "👗", label: "Boutiques" },
      ],
    },
  },

  bakery: {
    slug: "bakery",
    badge: "Online ordering for bakeries and cake shops",
    title: "Your bakery.",
    titleAccent: "Online and ready for orders.",
    description:
      "Show cakes, pastries and breads online. Let customers choose products, add custom details and send complete orders to WhatsApp.",
    primaryCta: "Create my bakery website",
    primaryHref: "/signup?industry=bakery",
    secondaryCta: "See how it works",
    secondaryHref: "#features",

    hero: {
      businessName: "Royal Bakery",
      businessTagline: "Handcrafted cakes",
      categories: ["🎂 Cakes", "🥐 Pastries", "🍞 Breads"],
      products: [
        {
          name: "Chocolate Truffle",
          price: "₹1,199",
          image:
            "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=400",
        },
        {
          name: "Butter Croissant",
          price: "₹120",
          image:
            "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=600&q=80",
      floatingMessage: {
        title: "New order · just now",
        item: "🎂 Chocolate Truffle × 1",
        detail: "Deliver at 6 PM · ₹1,199",
      },
    },

    marquee: [
      { icon: "🎂", label: "Bakeries" },
      { icon: "🍰", label: "Cake shops" },
      { icon: "🥐", label: "Pastry shops" },
      { icon: "🍞", label: "Bread shops" },
      { icon: "🎉", label: "Custom cakes" },
      { icon: "🧁", label: "Home bakers" },
    ],

    steps: {
      title: "From cake discovery to order,",
      titleAccent: "without the message maze.",
      items: [
        {
          n: "01",
          icon: "Store",
          title: "Add your products",
          desc: "Cakes, pastries, breads, sizes and prices.",
        },
        {
          n: "02",
          icon: "ShoppingBag",
          title: "Customers customize",
          desc: "Capture useful order details before WhatsApp.",
        },
        {
          n: "03",
          icon: "Zap",
          title: "Share your link",
          desc: "Instagram, WhatsApp, QR code or anywhere else.",
        },
        {
          n: "04",
          icon: "MessageCircle",
          title: "Get complete orders",
          desc: "Confirm instead of asking the same questions.",
        },
      ],
    },

    whatsapp: {
      title: "Cake orders arrive",
      titleAccent: "with the details included.",
      description:
        "Size, add-ons, delivery details and occasion information can travel with the order, making WhatsApp much easier to manage.",
      bullets: [
        "Customers see products and prices before messaging",
        "Capture size, add-ons and custom cake details",
        "Delivery and pickup information stays with the order",
      ],
      message: `*New Order — Royal Bakery*
Order ID: 8A2F91

*Customer:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Mode:* 🚚 Delivery
*Scheduled:* Sat 6:00 PM
*Occasion:* Birthday
*Cake message:* Happy Bday Aarav!

*Items:*
  • 1 × Chocolate Truffle Cake
    (Size: 1 kg | Candles)
    — ₹1,199

*Total:* ₹1,199`,
    },

    demos: {
      title: "See a bakery website in action.",
      description: "A storefront designed around products and cake orders.",
      emptyText: "Bakery demos are being prepared.",
      limit: 4,
    },

    cta: {
      emoji: "🎂",
      title: "Start taking bakery orders online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my bakery website",
    },

    footer: {
      title: "Your bakery.",
      titleAccent: "Online and ready for orders.",
      description:
        "Show cakes, pastries and breads online and receive structured customer orders through WhatsApp.",
      businessTitle: "Explore Indocia",
      businesses: [
        { href: "/", icon: "🏠", label: "Indocia homepage" },
        { href: "/restaurant", icon: "🍽️", label: "Restaurants" },
        { href: "/salon", icon: "✂️", label: "Salons" },
        { href: "/hotel", icon: "🏨", label: "Hotels" },
        { href: "/boutique", icon: "👗", label: "Boutiques" },
      ],
    },
  },

  hotel: {
    slug: "hotel",
    badge: "Room availability and direct booking for hotels",
    title: "Your hotel.",
    titleAccent: "Online with room bookings.",
    description:
      "Show your rooms, dates, availability and booking information in one simple storefront — with customer communication through WhatsApp.",
    primaryCta: "Create my hotel website",
    primaryHref: "/signup?industry=hotel",
    secondaryCta: "See how it works",
    secondaryHref: "#features",

    hero: {
      businessName: "Lakeview Stay",
      businessTagline: "Rooms & weekend stays",
      categories: ["🛏️ Rooms", "🌅 Suites", "🏨 Facilities"],
      products: [
        {
          name: "Deluxe Room",
          price: "₹2,499/night",
          image:
            "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=400",
        },
        {
          name: "Lakeview Suite",
          price: "₹4,999/night",
          image:
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=600&q=80",
      floatingMessage: {
        title: "Booking · requested",
        item: "🛏️ Deluxe Room · 2 nights",
        detail: "20–22 Sep · ₹4,998",
      },
    },

    marquee: [
      { icon: "🏨", label: "Hotels" },
      { icon: "🛏️", label: "Guest houses" },
      { icon: "🏡", label: "Homestays" },
      { icon: "🌴", label: "Resorts" },
      { icon: "🏠", label: "Villas" },
      { icon: "🔑", label: "Room bookings" },
    ],

    steps: {
      title: "From room discovery to booking,",
      titleAccent: "in one place.",
      items: [
        {
          n: "01",
          icon: "Store",
          title: "Show your rooms",
          desc: "Photos, rates, facilities and room details.",
        },
        {
          n: "02",
          icon: "CalendarDays",
          title: "Customers choose dates",
          desc: "Select check-in and check-out dates.",
        },
        {
          n: "03",
          icon: "Shield",
          title: "Check availability",
          desc: "Reduce overlapping room bookings.",
        },
        {
          n: "04",
          icon: "MessageCircle",
          title: "Confirm with the guest",
          desc: "Keep booking communication connected.",
        },
      ],
    },

    whatsapp: {
      title: "Booking requests arrive",
      titleAccent: "with guest details.",
      description:
        "Customers can send room and date requirements without needing a separate booking app, while the business keeps control of confirmation.",
      bullets: [
        "Room information and rates are visible upfront",
        "Date-based availability helps reduce double bookings",
        "Guest details can be confirmed through WhatsApp",
      ],
      message: `*New Room Booking — Lakeview Stay*
Booking ID: LV2H81

*Guest:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Room:* Deluxe Room
*Check-in:* Sat, 20 Sep
*Check-out:* Mon, 22 Sep
*Nights:* 2

*Status:* Requested`,
    },

    demos: {
      title: "See a hotel website in action.",
      description: "Rooms, availability and booking information in one place.",
      emptyText: "Hotel demos are being prepared.",
      limit: 4,
    },

    cta: {
      emoji: "🏨",
      title: "Put your rooms online.",
      description: "Start free and share your direct booking link.",
      button: "Create my hotel website",
    },

    footer: {
      title: "Your hotel.",
      titleAccent: "Online with room bookings.",
      description:
        "Show rooms, manage availability and connect with guests through a simple online storefront.",
      businessTitle: "Explore Indocia",
      businesses: [
        { href: "/", icon: "🏠", label: "Indocia homepage" },
        { href: "/restaurant", icon: "🍽️", label: "Restaurants" },
        { href: "/salon", icon: "✂️", label: "Salons" },
        { href: "/bakery", icon: "🎂", label: "Bakeries" },
        { href: "/boutique", icon: "👗", label: "Boutiques" },
      ],
    },
  },

  boutique: {
    slug: "boutique",
    badge: "A simple online storefront for boutiques",
    title: "Your boutique.",
    titleAccent: "Online and ready to sell.",
    description:
      "Show your collection, prices and variants in a beautiful storefront and let customers send complete product enquiries through WhatsApp.",
    primaryCta: "Create my boutique website",
    primaryHref: "/signup?industry=boutique",
    secondaryCta: "See how it works",
    secondaryHref: "#features",

    hero: {
      businessName: "The Style Studio",
      businessTagline: "Fashion & accessories",
      categories: ["👗 Dresses", "👜 Bags", "💍 Accessories"],
      products: [
        {
          name: "Floral Dress",
          price: "₹1,499",
          image:
            "https://images.unsplash.com/photo-1496747611176-843222e1e57c?w=400",
        },
        {
          name: "Everyday Tote",
          price: "₹899",
          image:
            "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1445205170230-053b83016050?w=600&q=80",
      floatingMessage: {
        title: "New enquiry · just now",
        item: "👗 Floral Dress · Size M",
        detail: "₹1,499 · WhatsApp",
      },
    },

    marquee: [
      { icon: "👗", label: "Boutiques" },
      { icon: "👜", label: "Fashion stores" },
      { icon: "👟", label: "Footwear" },
      { icon: "💍", label: "Accessories" },
      { icon: "🧣", label: "Ethnic wear" },
      { icon: "🛍️", label: "Local shops" },
    ],

    steps: {
      title: "From product discovery to enquiry,",
      titleAccent: "without the clutter.",
      items: [
        {
          n: "01",
          icon: "Store",
          title: "Build your catalogue",
          desc: "Photos, prices, sizes, colours and variants.",
        },
        {
          n: "02",
          icon: "ShoppingBag",
          title: "Customers browse",
          desc: "A clean storefront they can share anywhere.",
        },
        {
          n: "03",
          icon: "Zap",
          title: "Capture the details",
          desc: "Reduce repetitive product questions.",
        },
        {
          n: "04",
          icon: "MessageCircle",
          title: "Continue on WhatsApp",
          desc: "Talk, confirm and close the sale.",
        },
      ],
    },

    whatsapp: {
      title: "Product enquiries arrive",
      titleAccent: "with useful details.",
      description:
        "Customers can browse the catalogue first and send the relevant product information into WhatsApp instead of starting from a blank message.",
      bullets: [
        "Show products, prices and variants upfront",
        "Make your storefront easy to share on social media",
        "Continue conversations and confirmations through WhatsApp",
      ],
      message: `*New Enquiry — The Style Studio*

*Customer:* Neha Sharma
*Phone:* +91 98xxxx1234

*Product:* Floral Dress
*Size:* M
*Colour:* Blue
*Price:* ₹1,499

*Message:* Is this available?`,
    },

    demos: {
      title: "See a boutique website in action.",
      description: "A clean product catalogue connected to WhatsApp.",
      emptyText: "Boutique demos are being prepared.",
      limit: 4,
    },

    cta: {
      emoji: "👗",
      title: "Give your boutique a storefront.",
      description: "Show your collection and let customers reach you directly.",
      button: "Create my boutique website",
    },

    footer: {
      title: "Your boutique.",
      titleAccent: "Online and ready to sell.",
      description:
        "Show your products online and let customers continue the conversation through WhatsApp.",
      businessTitle: "Explore Indocia",
      businesses: [
        { href: "/", icon: "🏠", label: "Indocia homepage" },
        { href: "/restaurant", icon: "🍽️", label: "Restaurants" },
        { href: "/salon", icon: "✂️", label: "Salons" },
        { href: "/bakery", icon: "🎂", label: "Bakeries" },
        { href: "/hotel", icon: "🏨", label: "Hotels" },
      ],
    },
  },

  cafe: buildIndustry({
    slug: "cafe",
    mode: "order",
    badge: "Online ordering for cafés and coffee shops",
    title: "Your café.",
    titleAccent: "Online and ready to serve.",
    description:
      "Show your menu, coffees and bakes online. Customers order ahead for pickup or request a table — and it lands on your WhatsApp.",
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

  spa: buildIndustry({
    slug: "spa",
    mode: "booking",
    badge: "Treatment booking for spas and wellness studios",
    title: "Your spa.",
    titleAccent: "Online and ready for guests.",
    description:
      "Present treatments, packages and durations in a calm storefront. Guests pick a preferred time and the request arrives on your WhatsApp.",
    primaryCta: "Create my spa website",
    hero: {
      businessName: "Serenity Spa",
      businessTagline: "Massage & wellness",
      categories: ["💆 Massage", "🧖 Facials", "🪷 Aromatherapy"],
      products: [
        {
          name: "Aroma Massage (60 min)",
          price: "₹1,800",
          image:
            "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=400",
        },
        {
          name: "Facial (45 min)",
          price: "₹1,200",
          image:
            "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=600&q=80",
      floatingMessage: {
        title: "New booking · just now",
        item: "💆 Aroma Massage · 4:00 PM",
        detail: "Saturday · 60 min",
      },
    },
    marquee: [
      { icon: "💆", label: "Spas" },
      { icon: "🧖", label: "Day spas" },
      { icon: "🪷", label: "Wellness studios" },
      { icon: "🧴", label: "Massage centres" },
      { icon: "🕯️", label: "Aromatherapy" },
      { icon: "🌿", label: "Ayurvedic therapies" },
    ],
    cta: {
      emoji: "💆",
      title: "Give your spa a booking-ready website.",
      description: "Start free. Add treatments. Share your link.",
      button: "Create my spa website",
    },
  }),

  "pet-grooming": buildIndustry({
    slug: "pet-grooming",
    mode: "booking",
    badge: "Appointment booking for pet grooming studios",
    title: "Your pet grooming studio.",
    titleAccent: "Online with easy bookings.",
    description:
      "List services by breed and coat type, let owners pick a time slot, and receive booking requests with pet details on your WhatsApp.",
    primaryCta: "Create my grooming website",
    hero: {
      businessName: "Paws & Polish",
      businessTagline: "Grooming & spa for pets",
      categories: ["🛁 Bath", "✂️ Grooming", "🐕 Puppies"],
      products: [
        {
          name: "Full Grooming",
          price: "₹800",
          image:
            "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=400",
        },
        {
          name: "Bath & Brush",
          price: "₹450",
          image:
            "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=600&q=80",
      floatingMessage: {
        title: "New booking · just now",
        item: "✂️ Full Grooming · 11:00 AM",
        detail: "Golden Retriever · 90 min",
      },
    },
    marquee: [
      { icon: "🐾", label: "Pet grooming" },
      { icon: "🛁", label: "Dog bathing" },
      { icon: "✂️", label: "Pet spas" },
      { icon: "🐈", label: "Cat grooming" },
      { icon: "💅", label: "Nail trimming" },
      { icon: "🏷️", label: "Puppy packages" },
    ],
    cta: {
      emoji: "🐾",
      title: "Start taking grooming bookings.",
      description: "Start free. Add services. Share your link.",
      button: "Create my grooming website",
    },
  }),

  gym: buildIndustry({
    slug: "gym",
    mode: "booking",
    badge: "Membership plans and trial bookings for gyms",
    title: "Your gym.",
    titleAccent: "Online with membership plans.",
    description:
      "Show membership plans, class schedules and trial offers on a link you can share anywhere. Enquiries and trial requests arrive on WhatsApp.",
    primaryCta: "Create my gym website",
    hero: {
      businessName: "Iron Works Fitness",
      businessTagline: "Strength & conditioning",
      categories: ["💪 Weights", "🏃 Cardio", "🧘 Classes"],
      products: [
        {
          name: "Monthly Membership",
          price: "₹1,499",
          image:
            "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=400",
        },
        {
          name: "Personal Training Session",
          price: "₹2,500",
          image:
            "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600&q=80",
      floatingMessage: {
        title: "New enquiry · just now",
        item: "💪 Monthly Membership",
        detail: "Trial requested · this week",
      },
    },
    marquee: [
      { icon: "💪", label: "Gyms" },
      { icon: "🏋️", label: "CrossFit boxes" },
      { icon: "🧘", label: "Yoga studios" },
      { icon: "🥊", label: "Boxing gyms" },
      { icon: "🏃", label: "Running clubs" },
      { icon: "🤸", label: "Fitness classes" },
    ],
    cta: {
      emoji: "💪",
      title: "Put your gym online today.",
      description: "Free forever plan. No credit card. Share your plans.",
      button: "Create my gym website",
    },
  }),

  coworking: buildIndustry({
    slug: "coworking",
    mode: "booking",
    badge: "Desk plans and tour requests for coworking spaces",
    title: "Your coworking space.",
    titleAccent: "Online with desk plans.",
    description:
      "Show hot desks, cabins and day passes with prices. Visitors request a tour or trial day and the enquiry arrives on your WhatsApp.",
    primaryCta: "Create my coworking website",
    hero: {
      businessName: "Work Nest",
      businessTagline: "Desks, cabins & meeting rooms",
      categories: ["💼 Hot desks", "🪑 Cabins", "📅 Day passes"],
      products: [
        {
          name: "Hot Desk (Day Pass)",
          price: "₹499",
          image:
            "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=400",
        },
        {
          name: "Dedicated Desk",
          price: "₹6,999/mo",
          image:
            "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=600&q=80",
      floatingMessage: {
        title: "New tour request · just now",
        item: "💼 Day Pass · 2 people",
        detail: "This week · ₹998",
      },
    },
    marquee: [
      { icon: "💼", label: "Coworking" },
      { icon: "🪑", label: "Hot desks" },
      { icon: "🏢", label: "Private cabins" },
      { icon: "📅", label: "Day passes" },
      { icon: "🤝", label: "Meeting rooms" },
      { icon: "☕", label: "Work cafés" },
    ],
    cta: {
      emoji: "💼",
      title: "Put your coworking space online.",
      description: "Free forever plan. No credit card. Share your plans.",
      button: "Create my coworking website",
    },
  }),

  laundry: buildIndustry({
    slug: "laundry",
    mode: "order",
    badge: "Pickup requests and price lists for laundries",
    title: "Your laundry.",
    titleAccent: "Online with pickup requests.",
    description:
      "Publish your wash, iron and dry-clean prices. Customers send garment details and pickup slots to your WhatsApp in one structured message.",
    primaryCta: "Create my laundry website",
    hero: {
      businessName: "Fresh Fold",
      businessTagline: "Wash, iron & dry clean",
      categories: ["👕 Wash & iron", "🧥 Dry clean", "🛏️ Bedding"],
      products: [
        {
          name: "Shirt Wash & Iron",
          price: "₹40",
          image:
            "https://images.unsplash.com/photo-1545173168-9f1947eebb7f?w=400",
        },
        {
          name: "Suit Dry Clean",
          price: "₹350",
          image:
            "https://images.unsplash.com/photo-1489274495757-95c7c837b101?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1545173168-9f1947eebb7f?w=600&q=80",
      floatingMessage: {
        title: "New pickup request · just now",
        item: "👕 Wash & Iron × 8",
        detail: "Pickup tomorrow · ₹320",
      },
    },
    marquee: [
      { icon: "👕", label: "Laundries" },
      { icon: "🧺", label: "Wash & fold" },
      { icon: "🧥", label: "Dry cleaning" },
      { icon: "🛏️", label: "Bedding wash" },
      { icon: "⏱️", label: "Same-day service" },
      { icon: "🏠", label: "Doorstep pickup" },
    ],
    cta: {
      emoji: "👕",
      title: "Start taking pickup requests online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my laundry website",
    },
  }),

  "guest-house": buildIndustry({
    slug: "guest-house",
    mode: "booking",
    badge: "Direct bookings for guest houses and homestays",
    title: "Your guest house.",
    titleAccent: "Online with direct bookings.",
    description:
      "Show rooms, rates and house rules on your own link. Availability requests arrive on WhatsApp where you answer as the host.",
    primaryCta: "Create my guest house website",
    hero: {
      businessName: "Mango Grove Homestay",
      businessTagline: "Rooms & warm stays",
      categories: ["🛏️ Rooms", "🏡 Homestays", "☀️ Long stays"],
      products: [
        {
          name: "Standard Room",
          price: "₹1,299/night",
          image:
            "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=400",
        },
        {
          name: "Family Room",
          price: "₹1,999/night",
          image:
            "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=600&q=80",
      floatingMessage: {
        title: "New booking · just now",
        item: "🛏️ Standard Room · 2 nights",
        detail: "20–22 Sep · ₹2,598",
      },
    },
    marquee: [
      { icon: "🛖", label: "Guest houses" },
      { icon: "🏡", label: "Homestays" },
      { icon: "🏨", label: "Lodges" },
      { icon: "🌴", label: "Resorts" },
      { icon: "🏠", label: "Villas" },
      { icon: "🔑", label: "Long stays" },
    ],
    cta: {
      emoji: "🛖",
      title: "Take direct bookings for your stay.",
      description: "Start free. Add rooms. Share your link.",
      button: "Create my guest house website",
    },
  }),
};

export function getIndustryLanding(slug) {
  const config = industryLandingPages[slug];

  if (!config) return industryLandingPages.home;
  if (slug === "home") return config;

  const meta = getIndustry(slug);
  if (!meta) return config;

  const noun = getIndustryNoun(slug);

  return {
    ...config,
    seoTitle: meta.seoTitle,
    seoDescription: meta.seoDescription,
    intro:
      config.intro || {
        heading: `Your ${noun}, online in 60 seconds`,
        paragraphs: [meta.intro],
      },
    faq: config.faq || defaultFaq(noun, getIndustryMode(slug)),
    breadcrumbs: [
      { name: "Home", href: "/" },
      { name: meta.label, href: `/${meta.slug}` },
    ],
    related: {
      title: "Explore more businesses",
      links: relatedIndustryLinks(slug),
    },
  };
}
