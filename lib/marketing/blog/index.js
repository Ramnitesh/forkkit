/*
 * Blog post metadata. Content lives in lib/marketing/blog/content.jsx keyed by slug.
 * Keep publishedAt ISO-dated - it is emitted as datePublished in JSON-LD.
 */

import { INDUSTRY_POSTS } from "./posts-industries.js";

export const POSTS = [
  {
    slug: "whatsapp-ordering-for-bakeries",
    title: "How to Take Bakery Orders on WhatsApp (Without the Message Maze)",
    description:
      "Bakery orders over WhatsApp get messy fast. Here is a simple system for collecting sizes, add-ons and delivery details before the message ever reaches you.",
    publishedAt: "2026-08-12",
    tags: ["Bakeries", "WhatsApp ordering"],
    related: ["/bakery", "/cafe", "/local-shop"],
  },
  {
    slug: "restaurant-online-ordering-guide",
    title: "Restaurant Online Ordering: A Practical Guide for Small Restaurants",
    description:
      "You do not need a delivery app to take restaurant orders online. This guide covers digital menus, ordering links and WhatsApp workflows for small restaurants.",
    publishedAt: "2026-08-19",
    tags: ["Restaurants", "Online ordering"],
    related: ["/restaurant", "/cafe", "/cloud-kitchen"],
  },
  {
    slug: "salon-appointment-booking-tips",
    title: "Salon Appointment Booking: Stop Losing Calls and Fill More Chairs",
    description:
      "Every missed call is a missed appointment. Learn how salons use online booking links and WhatsApp confirmations to keep the calendar full.",
    publishedAt: "2026-08-26",
    tags: ["Salons", "Bookings"],
    related: ["/salon", "/spa", "/pet-grooming"],
  },
  {
    slug: "website-for-small-business-india",
    title: "Website for Small Business in India: What You Need (and What You Don't)",
    description:
      "A practical checklist for small Indian businesses: what a useful website must include, what to ignore, and how to get one live in a single afternoon.",
    publishedAt: "2026-09-02",
    tags: ["Websites", "Small business"],
    related: ["/website-builder", "/local-shop", "/industries"],
  },
  {
    slug: "tiffin-service-online-orders",
    title: "How to Take Tiffin Service Orders Online with WhatsApp",
    description:
      "Weekly menus, plans and delivery addresses - how tiffin services can collect complete orders online instead of decoding WhatsApp messages every morning.",
    publishedAt: "2026-09-09",
    tags: ["Tiffin services", "WhatsApp ordering"],
    related: ["/tiffin-service", "/cloud-kitchen", "/bakery"],
  },
  {
    slug: "hotel-direct-bookings",
    title: "How Hotels Can Get Direct Bookings Without Paying OTA Commission",
    description:
      "OTAs take a cut of every room booking. Here is how independent hotels and guest houses can drive direct booking requests through their own link and WhatsApp.",
    publishedAt: "2026-09-16",
    tags: ["Hotels", "Bookings"],
    related: ["/hotel", "/guest-house", "/online-booking"],
  },
  {
    slug: "digital-menu-for-restaurants",
    title: "Digital Menu for Restaurants: How to Build One That Gets Orders",
    description:
      "A good digital menu is more than a photo of your paper menu. Structure, pricing, photos and the small details that turn browsers into orders.",
    publishedAt: "2026-09-23",
    tags: ["Restaurants", "Menus"],
    related: ["/restaurant", "/cafe", "/cloud-kitchen"],
  },
  {
    slug: "instagram-bio-link-for-shops",
    title: "How to Turn Your Instagram Bio Link into Orders",
    description:
      "Your Instagram profile gets the views - but does it get the orders? A simple framework for turning bio-link traffic into structured WhatsApp orders.",
    publishedAt: "2026-09-30",
    tags: ["Marketing", "Instagram"],
    related: ["/local-shop", "/boutique", "/whatsapp-ordering"],
  },
  {
    slug: "qr-codes-for-shops",
    title: "How to Use QR Codes to Get Orders, Reviews and Repeat Customers",
    description:
      "QR codes on counters, tables and packaging are still one of the cheapest marketing tools for local shops. Here is where to place them and what they should link to.",
    publishedAt: "2026-10-01",
    tags: ["Marketing", "Local shops"],
    related: ["/local-shop", "/restaurant", "/loyalty-wallet"],
  },
  {
    slug: "loyalty-programs-for-local-businesses",
    title: "Loyalty Programs for Local Businesses: Points, Wallets and Referrals",
    description:
      "Repeat customers cost far less than new ones. A plain-English guide to loyalty wallets, points and referral rewards for small local businesses.",
    publishedAt: "2026-10-02",
    tags: ["Loyalty", "Small business"],
    related: ["/loyalty-wallet", "/referrals", "/membership"],
  },
  {
    slug: "cloud-kitchen-direct-orders",
    title: "Cloud Kitchen Direct Orders: How to Reduce Delivery App Commission",
    description:
      "Delivery apps charge 20–30% per order. Cloud kitchens can build a direct ordering channel with their own link, WhatsApp and repeat customers.",
    publishedAt: "2026-10-05",
    tags: ["Cloud kitchens", "Online ordering"],
    related: ["/cloud-kitchen", "/restaurant", "/whatsapp-ordering"],
  },
  {
    slug: "pet-grooming-booking-system",
    title: "Pet Grooming Bookings: What a Good Booking System Collects",
    description:
      "Breed, coat condition, temperament, duration - pet grooming bookings fail when details are missing. What to collect before the appointment, and how.",
    publishedAt: "2026-10-07",
    tags: ["Pet grooming", "Bookings"],
    related: ["/pet-grooming", "/salon", "/online-booking"],
  },
  {
    slug: "medical-shop-online-ordering",
    title: "Medical Shop Online Ordering: How Local Pharmacies Can Take Orders on WhatsApp",
    description:
      "Customers already WhatsApp their local chemist for medicines and health products. Here is how a medical shop can turn that into a clear, safe ordering flow with its own link.",
    publishedAt: "2026-11-04",
    tags: ["Medical shops", "WhatsApp ordering"],
    related: ["/medical-shop", "/local-shop", "/whatsapp-ordering"],
  },
  {
    slug: "medical-shop-home-delivery",
    title: "Home Delivery for Medical Shops: Serving Regular Customers Without Delivery Apps",
    description:
      "Senior citizens and monthly-medicine customers want delivery, not another app. A practical guide to running pharmacy home delivery with your own link, areas and timings.",
    publishedAt: "2026-11-11",
    tags: ["Medical shops", "Delivery"],
    related: ["/medical-shop", "/local-shop", "/whatsapp-ordering"],
  },
  {
    slug: "medical-shop-refill-reminders-loyalty",
    title: "Refill Reminders and Loyalty for Medical Shops: Keep Regular Customers Coming Back",
    description:
      "Most pharmacy revenue comes from repeat customers on monthly refills. How a medical shop can remember regulars, send refill nudges and reward loyalty without discounting medicines.",
    publishedAt: "2026-11-18",
    tags: ["Medical shops", "Loyalty"],
    related: ["/medical-shop", "/loyalty-wallet", "/referrals"],
  },
  // Industry posts: metadata only (the body is rendered by content-industries.jsx).
  ...INDUSTRY_POSTS.map(({ body, ...meta }) => meta),
];

export function getAllPosts() {
  return POSTS;
}

export function getPost(slug) {
  return POSTS.find((post) => post.slug === slug) || null;
}
