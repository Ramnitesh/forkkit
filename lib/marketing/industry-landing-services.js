/*
 * Spa, pet grooming, gym, coworking, laundry and guest house pages.
 * Merged into industryLandingPages by lib/marketing/industry-landing-data.js.
 */
import { buildIndustry } from "@/lib/marketing/industry-landing-build";

export const SERVICE_PAGES = {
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

  clinic: buildIndustry({
    slug: "clinic",
    mode: "booking",
    badge: "Appointment booking for clinics and doctors",
    title: "Your clinic.",
    titleAccent: "Online, with appointments on tap.",
    description:
      "Show your doctors, consultation types and fees. Patients pick a time slot and the appointment request arrives on your WhatsApp, ready for your front desk to confirm.",
    primaryCta: "Create my clinic website",
    hero: {
      businessName: "CareFirst Clinic",
      businessTagline: "Family medicine",
      categories: ["🩺 Consultations", "📋 Checkups", "🔁 Follow-ups"],
      products: [
        {
          name: "General Consultation",
          price: "₹500",
          image:
            "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?w=400",
        },
        {
          name: "Basic Health Checkup",
          price: "₹1,200",
          image:
            "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=400",
        },
      ],
      banner:
        "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=600&q=80",
      floatingMessage: {
        title: "New appointment · just now",
        item: "🩺 General Consultation",
        detail: "Tomorrow 11:00 AM · ₹500",
      },
    },
    marquee: [
      { icon: "🩺", label: "General physicians" },
      { icon: "🦷", label: "Dental clinics" },
      { icon: "👶", label: "Paediatricians" },
      { icon: "🧴", label: "Skin clinics" },
      { icon: "👁️", label: "Eye clinics" },
      { icon: "🦴", label: "Physiotherapy" },
    ],
    cta: {
      emoji: "🩺",
      title: "Let patients book online.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Create my clinic website",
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
