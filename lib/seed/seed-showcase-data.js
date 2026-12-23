/*
 * Showcase demo businesses: one per industry that has no store of its own, so
 * every industry landing page can show a real storefront in "See it in action".
 * Used by lib/seed/seed-showcase.js and lib/storefront/demo-fallbacks.js.
 *
 * Item tuple: [name, description, price, discountPrice|null, imageId, badges, diet?].
 * `imageId` is an Unsplash photo id (see img()).
 */

export const img = (id, width = 800) =>
  `https://images.unsplash.com/photo-${id}?w=${width}&q=80`;

export const SHOWCASE_DEMOS = [
  {
    slug: "annapurnatiffins",
    name: "Annapurna Tiffins",
    industry: "tiffin-service",
    tagline: "Home-style meals, delivered on time",
    logo: "1585937421612-70a008356fbe",
    banner: "1585937421612-70a008356fbe",
    primaryColor: "#065f46",
    accentColor: "#f59e0b",
    bgTint: "#ecfdf5",
    address: "14 Temple Road, Old Town",
    hours: { open: "07:00", close: "21:00", days: "Mon-Sat" },
    deliveryFee: 20,
    minOrder: 120,
    prepTimeMins: 45,
    seoDesc: "Weekly tiffin plans and home-style meals from Annapurna Tiffins.",
    categories: [
      {
        name: "Daily Meals",
        icon: "🍱",
        items: [
          ["Veg Thali", "Dal, 2 sabzi, 4 roti, rice, salad and sweet.", 140, null, "1585937421612-70a008356fbe", ["Bestseller"]],
          ["Mini Tiffin", "1 sabzi, dal, 3 roti and rice.", 100, 90, "1512621776951-a57141f2eefd", []],
          ["Special Paneer Thali", "Paneer main, dal, 4 roti, rice, raita and sweet.", 180, null, "1567620905732-2d1ec7ab7445", ["Popular"]],
        ],
      },
      {
        name: "Weekly Plans",
        icon: "📅",
        items: [
          ["Weekly Lunch Plan", "6 lunches, Monday to Saturday.", 750, 690, "1585937421612-70a008356fbe", ["Save 8%"]],
          ["Monthly Lunch + Dinner", "26 days of lunch and dinner tiffins.", 3900, 3600, "1512621776951-a57141f2eefd", []],
        ],
      },
    ],
  },
  {
    slug: "spiceroutekitchen",
    name: "Spice Route Kitchen",
    industry: "cloud-kitchen",
    tagline: "Delivery-only kitchen, cooked fresh to order",
    logo: "1565299624946-b28f40a0ae38",
    banner: "1565299624946-b28f40a0ae38",
    primaryColor: "#0f766e",
    accentColor: "#f97316",
    bgTint: "#f0fdfa",
    address: "9 Industrial Estate, Phase 2",
    hours: { open: "11:00", close: "23:30", days: "Mon-Sun" },
    deliveryFee: 30,
    minOrder: 200,
    prepTimeMins: 35,
    seoDesc: "Order biryani, pizzas and bowls direct from Spice Route Kitchen.",
    categories: [
      {
        name: "Mains",
        icon: "🍛",
        items: [
          ["Chicken Biryani", "Slow-cooked dum biryani with raita.", 260, null, "1631452180519-c014fe946bc7", ["Bestseller"], "non-veg"],
          ["Paneer Butter Masala Bowl", "Creamy paneer gravy with jeera rice.", 220, 199, "1567620905732-2d1ec7ab7445", []],
          ["Loaded Pizza", "Stone-baked with peppers, olives and mozzarella.", 340, null, "1565299624946-b28f40a0ae38", ["Popular"]],
        ],
      },
      {
        name: "Sides & Drinks",
        icon: "🥤",
        items: [
          ["Garlic Bread", "Toasted with herb butter.", 120, null, "1573140247632-f8fd74997d5c", []],
          ["Cold Coffee", "Thick and chilled.", 110, null, "1517701604599-bb29b565090c", []],
        ],
      },
    ],
  },
  {
    slug: "scoophaven",
    name: "Scoop Haven",
    industry: "ice-cream",
    tagline: "Small-batch ice cream and party tubs",
    logo: "1563805042-7684c019e1cb",
    banner: "1563805042-7684c019e1cb",
    primaryColor: "#db2777",
    accentColor: "#fb923c",
    bgTint: "#fff7ed",
    address: "3 Lake View Road",
    hours: { open: "12:00", close: "23:00", days: "Mon-Sun" },
    deliveryFee: 25,
    minOrder: 150,
    prepTimeMins: 20,
    seoDesc: "Order ice cream scoops, sundaes and party tubs from Scoop Haven.",
    categories: [
      {
        name: "Scoops & Sundaes",
        icon: "🍨",
        items: [
          ["Belgian Chocolate Scoop", "Rich dark chocolate, per scoop.", 90, null, "1563805042-7684c019e1cb", ["Bestseller"]],
          ["Banana Split Sundae", "Three scoops, banana, nuts and fudge.", 260, 229, "1551024601-bec78aea704b", []],
          ["Kulfi Falooda", "Classic kulfi with falooda and rose syrup.", 180, null, "1488900128323-21503983a07e", ["Popular"]],
        ],
      },
      {
        name: "Party Tubs",
        icon: "🎉",
        items: [
          ["Family Tub 1 L", "Pick any two flavours.", 480, null, "1563805042-7684c019e1cb", []],
          ["Party Tub 2.5 L", "Pick any three flavours, pre-order 1 day ahead.", 1050, 950, "1551024601-bec78aea704b", []],
        ],
      },
    ],
  },
  {
    slug: "serenespa",
    name: "Serene Spa",
    industry: "spa",
    tagline: "Massage, facials and quiet time",
    logo: "1540555700478-4be289fbecef",
    banner: "1540555700478-4be289fbecef",
    primaryColor: "#7c3aed",
    accentColor: "#f0abfc",
    bgTint: "#faf5ff",
    address: "27 Garden Street, Uptown",
    hours: { open: "10:00", close: "20:00", days: "Mon-Sun" },
    seoDesc: "Book massages, facials and spa packages at Serene Spa.",
    categories: [
      {
        name: "Massages",
        icon: "💆",
        items: [
          ["Swedish Massage (60 min)", "Full-body relaxation massage.", 2200, null, "1540555700478-4be289fbecef", ["Popular"]],
          ["Deep Tissue Massage (60 min)", "Targeted relief for tight muscles.", 2600, 2400, "1544161515-4ab6ce6db874", []],
          ["Foot Reflexology (30 min)", "Pressure-point foot massage.", 900, null, "1519823551278-64ac92734fb1", []],
        ],
      },
      {
        name: "Facials & Packages",
        icon: "🧖",
        items: [
          ["Glow Facial", "Deep cleanse, exfoliation and hydration.", 1500, null, "1570172619644-dfd03ed5d881", ["Bestseller"]],
          ["Couple's Retreat", "Two 60 min massages with tea.", 4800, 4400, "1540555700478-4be289fbecef", []],
        ],
      },
    ],
  },
  {
    slug: "pawfectgrooming",
    name: "Pawfect Grooming",
    industry: "pet-grooming",
    tagline: "Gentle grooming for dogs and cats",
    logo: "1516734212186-a967f81ad0d7",
    banner: "1516734212186-a967f81ad0d7",
    primaryColor: "#0369a1",
    accentColor: "#fbbf24",
    bgTint: "#f0f9ff",
    address: "62 Park Lane, Green Colony",
    hours: { open: "10:00", close: "19:00", days: "Tue-Sun" },
    seoDesc: "Book dog and cat grooming, spa baths and trims at Pawfect Grooming.",
    categories: [
      {
        name: "Dog Grooming",
        icon: "🐕",
        items: [
          ["Bath & Blow Dry (small)", "Shampoo, conditioner, blow dry, ear clean.", 700, null, "1516734212186-a967f81ad0d7", ["Popular"]],
          ["Full Groom (medium)", "Bath, haircut, nails and ear clean.", 1400, 1250, "1587300003388-59208cc962cb", ["Bestseller"]],
          ["De-shedding Treatment", "Reduces shedding for double-coated breeds.", 1100, null, "1583337130417-3346a1be7dee", []],
        ],
      },
      {
        name: "Cat Grooming",
        icon: "🐈",
        items: [
          ["Cat Bath & Brush", "Gentle bath with brushing.", 800, null, "1514888286974-6c03e2ca1dba", []],
          ["Nail Trim & Ear Clean", "Quick add-on service.", 300, null, "1514888286974-6c03e2ca1dba", []],
        ],
      },
    ],
  },
  {
    slug: "ironpulsefitness",
    name: "IronPulse Fitness",
    industry: "gym",
    tagline: "Strength, cardio and coaching under one roof",
    logo: "1534438327276-14e5300c3a48",
    banner: "1534438327276-14e5300c3a48",
    primaryColor: "#b91c1c",
    accentColor: "#facc15",
    bgTint: "#fef2f2",
    address: "5 Stadium Road, Sports Complex",
    hours: { open: "05:30", close: "22:30", days: "Mon-Sun" },
    seoDesc: "Join IronPulse Fitness: monthly memberships, personal training and day passes.",
    categories: [
      {
        name: "Memberships",
        icon: "🏋️",
        items: [
          ["Monthly Membership", "Unlimited gym access for 30 days.", 1800, null, "1534438327276-14e5300c3a48", ["Popular"]],
          ["Quarterly Membership", "3 months, save on the monthly rate.", 4800, 4500, "1571019613454-1cb2f99b2d8b", ["Best value"]],
          ["Day Pass", "Single-visit access.", 250, null, "1517836357463-d25dfeac3438", []],
        ],
      },
      {
        name: "Training",
        icon: "💪",
        items: [
          ["Personal Training (10 sessions)", "One-on-one with a certified coach.", 8000, 7200, "1571019613454-1cb2f99b2d8b", []],
          ["Group HIIT Class", "45 min high-intensity class.", 300, null, "1517836357463-d25dfeac3438", []],
        ],
      },
    ],
  },
  {
    slug: "hiveworks",
    name: "HiveWorks Cowork",
    industry: "coworking",
    tagline: "Desks, cabins and meeting rooms for focused teams",
    logo: "1497366216548-37526070297c",
    banner: "1497366216548-37526070297c",
    primaryColor: "#1d4ed8",
    accentColor: "#22d3ee",
    bgTint: "#eff6ff",
    address: "18 Tech Park, 3rd Floor",
    hours: { open: "08:00", close: "22:00", days: "Mon-Sat" },
    seoDesc: "Book hot desks, private cabins and meeting rooms at HiveWorks Cowork.",
    categories: [
      {
        name: "Desks",
        icon: "💻",
        items: [
          ["Hot Desk (day)", "Any open desk, Wi-Fi and coffee included.", 400, null, "1497366216548-37526070297c", ["Popular"]],
          ["Dedicated Desk (month)", "Your own desk and locker.", 7500, 6900, "1521737604893-d14cc237f11d", []],
        ],
      },
      {
        name: "Cabins & Meeting Rooms",
        icon: "🏢",
        items: [
          ["Private Cabin (4 seats, month)", "Lockable cabin for a small team.", 32000, null, "1497366216548-37526070297c", []],
          ["Meeting Room (per hour)", "Seats 8, projector and whiteboard.", 600, null, "1517502884422-41eaead166d4", ["Bestseller"]],
        ],
      },
    ],
  },
  {
    slug: "freshfoldlaundry",
    name: "FreshFold Laundry",
    industry: "laundry",
    tagline: "Wash, dry, iron and fold - picked up and delivered",
    logo: "1545173168-9f1947eebb7f",
    banner: "1545173168-9f1947eebb7f",
    primaryColor: "#0891b2",
    accentColor: "#a3e635",
    bgTint: "#ecfeff",
    address: "41 Station Road, Market Area",
    hours: { open: "08:00", close: "20:00", days: "Mon-Sat" },
    minOrder: 200,
    seoDesc: "Book laundry pickup, dry cleaning and ironing from FreshFold Laundry.",
    categories: [
      {
        name: "Wash & Fold",
        icon: "🧺",
        items: [
          ["Wash & Fold (per kg)", "Washed, dried and neatly folded.", 80, null, "1545173168-9f1947eebb7f", ["Popular"]],
          ["Wash & Iron (per kg)", "Washed, dried and steam ironed.", 110, 99, "1582735689369-4fe89db7114c", ["Bestseller"]],
        ],
      },
      {
        name: "Dry Clean & Ironing",
        icon: "👔",
        items: [
          ["Shirt / Trousers Dry Clean", "Per piece.", 150, null, "1517677208171-0bc6725a3e60", []],
          ["Suit Dry Clean (2-piece)", "Delicate cleaning and press.", 450, null, "1517677208171-0bc6725a3e60", []],
          ["Steam Iron (per piece)", "Crisp finish.", 15, null, "1582735689369-4fe89db7114c", []],
        ],
      },
    ],
  },
  {
    slug: "careplus",
    name: "CarePlus Pharmacy",
    industry: "medical-shop",
    tagline: "Health and wellness essentials, delivered home",
    logo: "1584308666744-24d5c474f2ae",
    banner: "1631549916768-4119b2e5f926",
    primaryColor: "#059669",
    accentColor: "#38bdf8",
    bgTint: "#ecfdf5",
    address: "7 Hospital Road, Near City Clinic",
    hours: { open: "08:00", close: "22:00", days: "Mon-Sun" },
    deliveryFee: 20,
    minOrder: 150,
    prepTimeMins: 30,
    seoDesc: "Order health, wellness, baby care and personal care products from CarePlus Pharmacy. Prescription items need a valid prescription.",
    categories: [
      {
        name: "Health & Wellness",
        icon: "💊",
        items: [
          ["Multivitamin (60 tablets)", "Daily multivitamin and mineral supplement.", 449, 399, "1584308666744-24d5c474f2ae", ["Bestseller"]],
          ["Vitamin C Chewables (30)", "Orange-flavoured immunity support.", 249, null, "1550572017-edd951b55104", []],
          ["Glucose Powder 500 g", "Instant energy drink mix.", 180, null, "1584308666744-24d5c474f2ae", []],
        ],
      },
      {
        name: "Baby & Personal Care",
        icon: "👶",
        items: [
          ["Baby Lotion 200 ml", "Gentle daily moisturiser.", 220, null, "1556228578-0d85b1a4d571", []],
          ["Hand Sanitizer 500 ml", "70% alcohol, pump bottle.", 190, 170, "1585435557343-3b092031a831", ["Popular"]],
          ["Sunscreen SPF 50", "Light, non-greasy, 100 g.", 420, null, "1556228578-0d85b1a4d571", []],
        ],
      },
      {
        name: "First Aid & Devices",
        icon: "🩺",
        items: [
          ["Digital Thermometer", "Fast, accurate reading.", 249, null, "1583947215259-38e31be8751f", ["Popular"]],
          ["First Aid Kit (Home)", "Bandages, antiseptic, gauze and more.", 699, 599, "1631549916768-4119b2e5f926", []],
          ["Blood Pressure Monitor", "Automatic upper-arm monitor.", 1799, 1599, "1631549916768-4119b2e5f926", []],
        ],
      },
      {
        name: "Prescription Medicines",
        icon: "📄",
        items: [
          ["Upload your prescription", "Send a valid prescription with your order. Our pharmacist verifies it before dispensing.", 0, null, "1631549916768-4119b2e5f926", ["Prescription required"]],
        ],
      },
    ],
  },
  {
    slug: "healwell",
    name: "HealWell Medicals",
    industry: "medical-shop",
    tagline: "Your trusted neighbourhood chemist",
    logo: "1587854692152-cbe660dbde88",
    banner: "1587854692152-cbe660dbde88",
    primaryColor: "#0e7490",
    accentColor: "#f97316",
    bgTint: "#ecfeff",
    address: "112 Gandhi Market, Main Road",
    hours: { open: "07:30", close: "23:00", days: "Mon-Sun" },
    deliveryFee: 15,
    minOrder: 100,
    prepTimeMins: 25,
    seoDesc: "Order everyday health products, diabetes care, elder care and personal care from HealWell Medicals. Prescription items need a valid prescription.",
    categories: [
      {
        name: "Everyday Health",
        icon: "🌿",
        items: [
          ["Protein Powder 500 g", "Chocolate-flavoured nutrition supplement.", 899, 799, "1584308666744-24d5c474f2ae", ["Popular"]],
          ["ORS Electrolyte Sachets (10)", "Orange-flavoured oral rehydration mix.", 120, null, "1550572017-edd951b55104", []],
          ["Herbal Cough Syrup 100 ml", "Honey and tulsi blend.", 110, null, "1584308666744-24d5c474f2ae", []],
        ],
      },
      {
        name: "Diabetes & Elder Care",
        icon: "🩸",
        items: [
          ["Glucometer with 25 Strips", "Easy-to-read display for home testing.", 999, 899, "1631549916768-4119b2e5f926", ["Bestseller"]],
          ["Sugar-Free Sweetener (100 tabs)", "Zero-calorie tablets.", 130, null, "1550572017-edd951b55104", []],
          ["Adult Diapers (Pack of 10)", "Medium, high absorbency.", 480, null, "1631549916768-4119b2e5f926", []],
          ["Walking Stick (Adjustable)", "Lightweight aluminium.", 650, 590, "1631549916768-4119b2e5f926", []],
        ],
      },
      {
        name: "Personal Care",
        icon: "🧴",
        items: [
          ["Face Wash 100 ml", "Gentle daily cleanser.", 175, null, "1556228578-0d85b1a4d571", []],
          ["Toothpaste Family Pack", "Fluoride, 2 x 200 g.", 210, 190, "1556228578-0d85b1a4d571", []],
          ["Cotton Rolls & Swabs Combo", "Sterile, for everyday use.", 95, null, "1585435557343-3b092031a831", []],
        ],
      },
      {
        name: "Prescription Medicines",
        icon: "📄",
        items: [
          ["Upload your prescription", "Send a valid prescription with your order. Our pharmacist verifies it before dispensing.", 0, null, "1631549916768-4119b2e5f926", ["Prescription required"]],
        ],
      },
    ],
  },
  {
    slug: "carefirstclinic",
    name: "CareFirst Clinic",
    industry: "clinic",
    tagline: "Family medicine, with appointments that start on time",
    logo: "1631217868264-e5b90bb7e133",
    banner: "1519494026892-80bbd2d6fd0d",
    primaryColor: "#0e7490",
    accentColor: "#38bdf8",
    bgTint: "#ecfeff",
    address: "21 Health Avenue, Near Bus Stand",
    hours: { open: "09:00", close: "20:00", days: "Mon-Sat" },
    seoDesc: "Book a doctor appointment online at CareFirst Clinic: consultations, health checkups and follow-up visits.",
    categories: [
      {
        name: "Consultations",
        icon: "🩺",
        items: [
          ["General Consultation", "In-clinic visit with the physician (15 min).", 500, null, "1631217868264-e5b90bb7e133", ["Popular"]],
          ["Child Health Consultation", "Paediatric check for children up to 12 years.", 600, null, "1519494026892-80bbd2d6fd0d", []],
          ["Senior Citizen Consultation", "Longer 25 min visit with review of ongoing care.", 650, 550, "1631217868264-e5b90bb7e133", []],
        ],
      },
      {
        name: "Health Checkups",
        icon: "📋",
        items: [
          ["Basic Health Checkup", "Vitals, BMI and a physician review.", 1200, 999, "1519494026892-80bbd2d6fd0d", ["Bestseller"]],
          ["Annual Wellness Package", "Checkup, consultation and a follow-up within 30 days.", 3500, 2999, "1631217868264-e5b90bb7e133", []],
        ],
      },
      {
        name: "Follow-ups",
        icon: "🔁",
        items: [
          ["Follow-up Visit", "Review within 7 days of your last consultation.", 250, null, "1631217868264-e5b90bb7e133", []],
        ],
      },
    ],
  },
  {
    slug: "smilebrightdental",
    name: "SmileBright Dental",
    industry: "clinic",
    tagline: "Gentle dental care for the whole family",
    logo: "1629909613654-28e377c37b09",
    banner: "1606811841689-23dfddce3e95",
    primaryColor: "#0369a1",
    accentColor: "#22d3ee",
    bgTint: "#f0f9ff",
    address: "8 Crescent Plaza, First Floor",
    hours: { open: "10:00", close: "20:30", days: "Mon-Sat" },
    seoDesc: "Book dental appointments online at SmileBright Dental: checkups, cleaning, whitening and orthodontic consultations.",
    categories: [
      {
        name: "Checkups & Cleaning",
        icon: "🦷",
        items: [
          ["Dental Checkup", "Examination and treatment advice.", 400, null, "1629909613654-28e377c37b09", ["Popular"]],
          ["Scaling & Polishing", "Professional cleaning for healthier gums.", 1500, 1299, "1606811841689-23dfddce3e95", ["Bestseller"]],
        ],
      },
      {
        name: "Treatments",
        icon: "✨",
        items: [
          ["Teeth Whitening", "One-hour in-clinic whitening session.", 6500, 5800, "1606811841689-23dfddce3e95", []],
          ["Braces Consultation", "Assessment and treatment planning with the orthodontist.", 700, null, "1629909613654-28e377c37b09", []],
          ["Root Canal Consultation", "Evaluation with X-ray advice before treatment.", 600, null, "1629909613654-28e377c37b09", []],
        ],
      },
    ],
  },
  {
    slug: "glowskinclinic",
    name: "GlowSkin Clinic",
    industry: "clinic",
    tagline: "Dermatology consultations for skin and hair",
    logo: "1588776814546-1ffcf47267a5",
    banner: "1579684385127-1ef15d508118",
    primaryColor: "#be185d",
    accentColor: "#f9a8d4",
    bgTint: "#fdf2f8",
    address: "46 Rose Lane, Opposite City Mall",
    hours: { open: "11:00", close: "19:00", days: "Mon-Sat" },
    seoDesc: "Book skin and hair consultations at GlowSkin Clinic with an experienced dermatologist.",
    categories: [
      {
        name: "Dermatology",
        icon: "🧴",
        items: [
          ["Skin Consultation", "Concerns such as acne, pigmentation and rashes.", 800, null, "1588776814546-1ffcf47267a5", ["Popular"]],
          ["Hair Fall Consultation", "Scalp assessment and a personalised plan.", 800, 700, "1579684385127-1ef15d508118", []],
          ["Follow-up Consultation", "Review within 30 days of your first visit.", 400, null, "1588776814546-1ffcf47267a5", []],
        ],
      },
      {
        name: "Procedures",
        icon: "✨",
        items: [
          ["Chemical Peel Session", "Gentle peel for glow and texture.", 2500, 2200, "1579684385127-1ef15d508118", []],
          ["Acne Care Package (3 visits)", "Consultation, treatment and review.", 4500, 3999, "1588776814546-1ffcf47267a5", ["Best value"]],
        ],
      },
    ],
  },
];
