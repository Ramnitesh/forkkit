/*
 * Central registry of every public industry page on indocia.in.
 *
 * Used by: footer links, /industries hub, sitemap, hub page metadata,
 * city pages and related-industry links. Add a new industry here AND
 * add its landing config in lib/marketing/industry-landing-data.js + a folder
 * under app/.
 */

export const INDUSTRIES = [
  {
    slug: "bakery",
    label: "Bakeries",
    icon: "🎂",
    group: "food",
    cities: true,
    seoTitle: "Bakery Website & WhatsApp Online Ordering | Indocia",
    seoDescription:
      "Create a bakery website in minutes. Show cakes, pastries and breads, take online orders and receive them ready on WhatsApp. Free forever plan.",
    intro:
      "From custom cakes to fresh bread and daily pastries, customers expect to see your products before they buy. Indocia gives your bakery a shareable online storefront with prices, sizes and add-ons - and every order lands in your WhatsApp with the details already filled in.",
  },
  {
    slug: "restaurant",
    label: "Restaurants",
    icon: "🍽️",
    group: "food",
    cities: true,
    seoTitle: "Restaurant Website, Digital Menu & WhatsApp Ordering | Indocia",
    seoDescription:
      "Build a restaurant website with a digital menu, online ordering and table bookings. Orders and reservations arrive on WhatsApp. Start free.",
    intro:
      "Your menu deserves more than a PDF or a social media post. With Indocia your restaurant gets a digital menu customers can browse on any phone, ordering for pickup or delivery, and table booking requests - all collected into clear WhatsApp messages your team can confirm in seconds.",
  },
  {
    slug: "cafe",
    label: "Cafés",
    icon: "☕",
    group: "food",
    cities: true,
    seoTitle: "Café Website with Online Ordering | Indocia",
    seoDescription:
      "Create a café website with your menu, prices and online ordering. Customers order ahead on WhatsApp - perfect for coffee shops and bakeries with seating. Free to start.",
    intro:
      "Whether you run a three-table coffee shop or a busy all-day café, Indocia puts your menu, specials and ordering in one place. Customers browse on their phone, place an order or reserve a table, and the request arrives on your WhatsApp ready to confirm - no extra app for your staff to learn.",
  },
  {
    slug: "tiffin-service",
    label: "Tiffin services",
    icon: "🍱",
    group: "food",
    cities: true,
    seoTitle: "Tiffin Service Website & Weekly Meal Orders | Indocia",
    seoDescription:
      "Launch a tiffin service website with weekly menus, subscription plans and WhatsApp ordering. Customers pick plans and days; you get structured orders. Free forever.",
    intro:
      "Tiffin businesses run on menus, plans and punctual delivery - not on endless message threads. Indocia lets you publish weekly menus, let customers choose plans, days and add-ons, and send every order to WhatsApp in a format your kitchen can act on immediately.",
  },
  {
    slug: "cloud-kitchen",
    label: "Cloud kitchens",
    icon: "🍕",
    group: "food",
    cities: false,
    seoTitle: "Cloud Kitchen Website & Direct WhatsApp Ordering | Indocia",
    seoDescription:
      "Take direct orders for your cloud kitchen with an online menu and WhatsApp ordering - and stop paying commission on every delivery. Free forever plan.",
    intro:
      "Delivery-only kitchens live and die by order volume and margins. Indocia gives your cloud kitchen a direct ordering channel - share your storefront link on listings and social media, take orders on WhatsApp, and keep more of every rupee instead of paying commission on each delivery.",
  },
  {
    slug: "ice-cream",
    label: "Ice cream parlours",
    icon: "🍦",
    group: "food",
    cities: false,
    seoTitle: "Ice Cream Parlour Website & Pre-Orders | Indocia",
    seoDescription:
      "Create an ice cream parlour website with flavours, tubs and party pre-orders. Customers order on WhatsApp - perfect for summers and celebrations. Free to start.",
    intro:
      "Flavours change, tubs sell out, and party orders need advance notice. Indocia keeps your flavour list, tub sizes and pre-order options updated online, so customers see what is available today and send complete orders straight to your WhatsApp.",
  },
  {
    slug: "florist",
    label: "Florists",
    icon: "🌸",
    group: "retail",
    cities: true,
    seoTitle: "Florist Website & WhatsApp Flower Ordering | Indocia",
    seoDescription:
      "Build a florist website with bouquets, arrangements and occasion-based pre-orders. Customers order and share delivery details on WhatsApp. Free forever.",
    intro:
      "Flowers are bought for occasions - birthdays, weddings, farewells - and delivery details matter as much as the bouquet. Indocia shows your arrangements with prices and photographs, captures the occasion, recipient and delivery time, and sends a complete order to your WhatsApp.",
  },
  {
    slug: "boutique",
    label: "Boutiques",
    icon: "👗",
    group: "retail",
    cities: true,
    seoTitle: "Boutique Website & Online Product Catalogue | Indocia",
    seoDescription:
      "Give your boutique an online storefront with your collection, prices, sizes and colours. Product enquiries arrive on WhatsApp with the details. Free to start.",
    intro:
      "Your collection changes often, and customers want to see it before visiting. Indocia turns your boutique into a clean online catalogue with photos, prices, sizes and variants - and enquiries arrive on WhatsApp with the product details attached, so you can confirm instead of chasing basic questions.",
  },
  {
    slug: "local-shop",
    label: "Local shops",
    icon: "🛍️",
    group: "retail",
    cities: true,
    seoTitle: "Local Shop Website & WhatsApp Orders | Indocia",
    seoDescription:
      "Take your local shop online with a product catalogue, prices and WhatsApp ordering. Share your link on Instagram and Google. Free forever plan.",
    intro:
      "Grocery, hardware, gift or general store - if it is on your shelf, it can be on your storefront. Indocia helps you put products, prices and stock updates online in minutes, so customers check availability before they call and send structured orders to your WhatsApp.",
  },
  {
    slug: "medical-shop",
    label: "Medical shops",
    icon: "💊",
    group: "retail",
    cities: true,
    seoTitle: "Medical Shop Website & WhatsApp Ordering | Indocia",
    seoDescription:
      "Put your medical shop or pharmacy online with a health and wellness catalogue, home delivery and WhatsApp ordering. Free forever plan.",
    intro:
      "Customers already message their chemist on WhatsApp. Indocia gives your medical shop a storefront with health, wellness and personal-care products, delivery details and prescription notes - so every order reaches you complete and your pharmacist stays in charge of what is dispensed.",
  },
  {
    slug: "gift-shop",
    label: "Gift shops",
    icon: "🎁",
    group: "retail",
    cities: false,
    seoTitle: "Gift Shop Website & WhatsApp Ordering | Indocia",
    seoDescription:
      "Create a gift shop website with hampers, wraps and festive collections. Customers order on WhatsApp with gift notes and delivery details. Free to start.",
    intro:
      "Gift shopping is about occasions and timing. Indocia puts your hampers, wrapped gifts and seasonal collections online with prices and photographs - and captures gift notes, delivery dates and recipient details before the order ever reaches your WhatsApp.",
  },
  {
    slug: "home-decor",
    label: "Home decor",
    icon: "🕯️",
    group: "retail",
    cities: false,
    seoTitle: "Home Decor Shop Website & Enquiry Catalogue | Indocia",
    seoDescription:
      "Show your home decor and furnishings in an online catalogue with prices. Enquiries and orders arrive on WhatsApp with product details. Free forever plan.",
    intro:
      "Home decor customers compare finishes, sizes and colours before they buy. Indocia puts your catalogue - with photos, dimensions and prices - in their pocket, and every enquiry arrives on WhatsApp referencing the exact product instead of a vague description.",
  },
  {
    slug: "stationery",
    label: "Stationery shops",
    icon: "📓",
    group: "retail",
    cities: false,
    seoTitle: "Stationery Shop Website & WhatsApp Ordering | Indocia",
    seoDescription:
      "Take your stationery or gift store online with a product catalogue and WhatsApp ordering. Ideal for school, office and gifting supplies. Free to start.",
    intro:
      "Stationery stores sell hundreds of small items, and customers want to know if something is in stock before they travel. Indocia gives you a shareable catalogue of your books, supplies and gift ranges, with orders and enquiries collected on WhatsApp.",
  },
  {
    slug: "salon",
    label: "Salons",
    icon: "💇",
    group: "beauty",
    cities: true,
    seoTitle: "Salon Website & Appointment Booking on WhatsApp | Indocia",
    seoDescription:
      "Create a salon website with services, prices and online appointment booking. Customers pick a time; confirmations happen on WhatsApp. Free forever plan.",
    intro:
      "Missed calls mean missed appointments. Indocia shows your services, prices and durations online, lets customers pick an available time, and sends the booking request to your WhatsApp - so the conversation continues where your team already works.",
  },
  {
    slug: "spa",
    label: "Spas",
    icon: "💆",
    group: "beauty",
    cities: true,
    seoTitle: "Spa Website & Treatment Booking | Indocia",
    seoDescription:
      "Build a spa website with treatments, packages and online booking. Guests reserve time slots and you confirm on WhatsApp. Free to start.",
    intro:
      "Spa guests expect a calm, premium experience - starting with how they book. Indocia presents your treatments, packages and durations in a clean storefront, collects the preferred date and time, and delivers the booking request to your WhatsApp ready to confirm.",
  },
  {
    slug: "pet-grooming",
    label: "Pet grooming",
    icon: "🐾",
    group: "health",
    cities: false,
    seoTitle: "Pet Grooming Website & Booking | Indocia",
    seoDescription:
      "Create a pet grooming website with services, breeds, pricing and appointment booking. Booking requests arrive on WhatsApp with pet details. Free forever.",
    intro:
      "Grooming appointments depend on details - breed, coat, temperament and timing. Indocia lets pet owners browse your services and prices, pick a slot, and send a booking request with the pet's details to your WhatsApp before the first scissor moves.",
  },
  {
    slug: "clinic",
    label: "Clinics & doctors",
    icon: "🩺",
    group: "health",
    cities: false,
    seoTitle: "Clinic & Doctor Appointment Booking Website | Indocia",
    seoDescription:
      "Create a clinic website with doctors, consultation fees and online appointment booking. Booking requests arrive on WhatsApp with patient details. Free to start.",
    intro:
      "Patients want to know who they will see, when, and what it costs. Indocia gives your clinic a storefront with doctors, consultation types and fees, lets patients pick a time slot, and sends the appointment request to your WhatsApp with the details your front desk needs.",
  },
  {
    slug: "gym",
    label: "Gyms & fitness",
    icon: "💪",
    group: "health",
    cities: false,
    seoTitle: "Gym Website, Memberships & Trial Booking | Indocia",
    seoDescription:
      "Launch a gym or fitness studio website with membership plans, class schedules and free trial requests - collected on WhatsApp. Free forever plan.",
    intro:
      "New members join after they see the plans, the classes and the space. Indocia puts memberships, schedules and trial offers on a storefront you can share anywhere, and every enquiry or trial request arrives on your WhatsApp with the member's details ready.",
  },
  {
    slug: "coworking",
    label: "Coworking spaces",
    icon: "💼",
    group: "spaces",
    cities: false,
    seoTitle: "Coworking Space Website & Desk Booking | Indocia",
    seoDescription:
      "Show your coworking space online with desk plans, day passes and tour requests. Enquiries arrive on WhatsApp with the details. Free to start.",
    intro:
      "Coworking decisions start with plans and availability. Indocia shows your hot desks, cabins and day passes with prices, lets visitors request a tour or a trial day, and sends the enquiry to your WhatsApp - ready to schedule instead of buried in a contact form.",
  },
  {
    slug: "laundry",
    label: "Laundries",
    icon: "👕",
    group: "everyday",
    cities: false,
    seoTitle: "Laundry Website & WhatsApp Pickup Requests | Indocia",
    seoDescription:
      "Create a laundry or dry-cleaning website with price lists and WhatsApp pickup requests. Customers send garment details before pickup. Free forever plan.",
    intro:
      "Laundry runs on item counts, service types and pickup windows. Indocia puts your price list online, so customers send garment details and pickup requests to your WhatsApp in a structured message - fewer calls, clearer quotes, faster pickups.",
  },
  {
    slug: "hotel",
    label: "Hotels",
    icon: "🏨",
    group: "spaces",
    cities: true,
    seoTitle: "Hotel Website & Direct Room Bookings on WhatsApp | Indocia",
    seoDescription:
      "Create a hotel website with rooms, rates and direct booking requests. Guests book on WhatsApp without OTA commissions. Free forever plan.",
    intro:
      "Every booking through an OTA costs you commission. Indocia shows your rooms, rates and facilities on your own storefront, collects check-in and check-out dates, and sends direct booking requests to your WhatsApp - guests book with you, not through a marketplace.",
  },
  {
    slug: "guest-house",
    label: "Guest houses",
    icon: "🛖",
    group: "spaces",
    cities: false,
    seoTitle: "Guest House Website & Direct Booking Requests | Indocia",
    seoDescription:
      "Give your guest house or homestay a website with rooms, rates and direct WhatsApp booking. Share your link and skip the marketplace fees. Free to start.",
    intro:
      "Guest houses and homestays thrive on direct, personal bookings. Indocia gives you a simple storefront with rooms, rates and house rules, and every availability request lands on your WhatsApp where you can answer as the host - not as a listing number.",
  },
];

export const INDUSTRY_BY_SLUG = Object.fromEntries(
  INDUSTRIES.map((industry) => [industry.slug, industry])
);

export const INDUSTRIES_WITH_CITIES = INDUSTRIES.filter(
  (industry) => industry.cities
);

export function hasIndustry(slug) {
  return Object.prototype.hasOwnProperty.call(INDUSTRY_BY_SLUG, slug);
}

export function getIndustry(slug) {
  return INDUSTRY_BY_SLUG[slug] || null;
}

export function getRelatedIndustries(slug, limit = 6) {
  const industry = getIndustry(slug);
  if (!industry) return [];

  const sameGroup = INDUSTRIES.filter(
    (item) => item.group === industry.group && item.slug !== slug
  );
  const others = INDUSTRIES.filter(
    (item) => item.group !== industry.group && item.slug !== slug
  );

  return [...sameGroup, ...others].slice(0, limit);
}

export function relatedIndustryLinks(slug, limit = 6) {
  return getRelatedIndustries(slug, limit).map((industry) => ({
    href: `/${industry.slug}`,
    label: industry.label,
    icon: industry.icon,
  }));
}
