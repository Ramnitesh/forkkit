/*
 * The defaults an industry page is built from: ordering model, noun, steps,
 * WhatsApp copy and FAQs.
 */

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
  "medical-shop": "enquiry",
  "gift-shop": "order",
  "home-decor": "enquiry",
  stationery: "enquiry",
  salon: "booking",
  spa: "booking",
  "pet-grooming": "booking",
  clinic: "booking",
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
  "medical-shop": "medical shop",
  "gift-shop": "gift shop",
  "home-decor": "home decor shop",
  stationery: "stationery shop",
  salon: "salon",
  spa: "spa",
  "pet-grooming": "pet grooming studio",
  clinic: "clinic",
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
    return `*New Booking - ${hero.businessName}*
Booking ID: BK8Q31

*Customer:* Priya Sharma
*Phone:* +91 98xxxx1234
*Service:* ${first.name}
*Date:* Sat, 20 Sep
*Time:* 5:00 PM

*Status:* Requested`;
  }

  if (mode === "enquiry") {
    return `*New Enquiry - ${hero.businessName}*

*Customer:* Neha Sharma
*Phone:* +91 98xxxx1234

*Product:* ${first.name}
*Price:* ${first.price}

*Message:* Is this available?`;
  }

  return `*New Order - ${hero.businessName}*
Order ID: 7K2M49

*Customer:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Mode:* 🚚 Delivery
*Scheduled:* Today, 6:00 PM

*Items:*
  • 1 × ${first.name} - ${first.price}
  • 1 × ${second.name} - ${second.price}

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
 * Default FAQ per ordering mode - overridden by city pages or explicit
 * config when industry-specific questions are needed.
 */
export function defaultFaq(noun, mode) {
  const byMode = {
    order: [
      {
        q: `How do customers place orders on my ${noun} website?`,
        a: "Customers open your Indocia link, browse products with photos and prices, add items and send the order. It reaches your WhatsApp with customer details, items and delivery or pickup information already filled in - you simply reply to confirm.",
      },
      {
        q: `Can I share my ${noun} storefront on Instagram and Google?`,
        a: "Yes. Put the link in your Instagram bio, WhatsApp status and Google profile, or print it as a QR code on your counter. The same link opens on any phone browser.",
      },
    ],
    booking: [
      {
        q: `How do customers book on my ${noun} website?`,
        a: "Customers open your link, choose the service or room they want, pick a date and an available time, and send the request. It arrives on your WhatsApp with all the details - you reply to confirm the slot.",
      },
      {
        q: `Does the ${noun} booking system prevent double bookings?`,
        a: "Available slots are shown based on the schedule and availability you set, which helps avoid overlapping requests. You still have the final say and confirm every booking on WhatsApp.",
      },
    ],
    enquiry: [
      {
        q: `How do enquiries from my ${noun} website reach me?`,
        a: "Customers browse your catalogue, open the product they are interested in and send an enquiry. The message arrives on your WhatsApp with the product, price and options already referenced - no more guessing which item someone means.",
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
export function buildIndustry({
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
