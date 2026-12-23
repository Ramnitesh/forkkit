/*
 * Pet grooming and laundry store types.
 * Added to TEMPLATES by lib/storefront/templates.js.
 */

// ==================== Clinic / Doctor appointments ====================
export const CLINIC_TEMPLATE = {
  label: "Clinic & Doctor",
  labelKey: "clinic",
  industryGroups: ["health"],
  isServiceTemplate: true,
  theme: {
    primaryColor: "#0e7490",
    accentColor: "#38bdf8",
    bgTint: "#ecfeff",
    banner:
      "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=1600&q=80",
  },
  categories: [
    { name: "Consultations", icon: "🩺" },
    { name: "Health Checkups", icon: "📋" },
    { name: "Follow-ups", icon: "🔁" },
  ],
  products: [
    {
      cat: "Consultations",
      name: "General Consultation",
      description: "In-clinic consultation with the doctor (15 min).",
      price: 500,
      rating: 4.8,
      badges: ["Popular"],
      images: [
        "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?w=800",
      ],
    },
    {
      cat: "Health Checkups",
      name: "Basic Health Checkup",
      description: "Vitals, BMI and a physician review.",
      price: 1200,
      rating: 4.7,
      badges: [],
      images: [
        "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=800",
      ],
    },
    {
      cat: "Follow-ups",
      name: "Follow-up Visit",
      description: "Review within 7 days of your last consultation.",
      price: 250,
      rating: 4.8,
      badges: [],
      images: [
        "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?w=800",
      ],
    },
  ],
};

// ==================== Pet Grooming ====================
export const PET_GROOMING_TEMPLATE = {
  label: "Pet Grooming",
  labelKey: "pet_grooming",
  industryGroups: ["health"],
  isServiceTemplate: true,
  theme: {
    primaryColor: "#7c2d12",
    accentColor: "#f59e0b",
    bgTint: "#fffbeb",
    banner:
      "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=1600&q=80",
  },
  categories: [
    { name: "Bath & Wash", icon: "🛁" },
    { name: "Grooming & Trimming", icon: "✂️" },
    { name: "Nail Care", icon: "💅" },
    { name: "Ear & Teeth", icon: "🦷" },
    { name: "Spa & Add-ons", icon: "✨" },
    { name: "Packages", icon: "🎁" },
  ],
  products: [
    {
      cat: "Bath & Wash",
      name: "Bath & Brush",
      description: "Gentle bath, blow dry and brushing.",
      price: 499,
      rating: 4.8,
      badges: ["Popular"],
      images: [
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800",
      ],
      variants: [
        {
          name: "Size",
          options: [
            { label: "Small", priceDelta: 0 },
            { label: "Medium", priceDelta: 100 },
            { label: "Large", priceDelta: 200 },
          ],
        },
      ],
    },
    {
      cat: "Grooming & Trimming",
      name: "Full Grooming",
      description: "Complete grooming with haircut, bath, nails and ears.",
      price: 1299,
      rating: 4.9,
      badges: ["Bestseller"],
      images: [
        "https://images.unsplash.com/photo-1518717758536-85ae29035b6d?w=800",
      ],
      variants: [
        {
          name: "Size",
          options: [
            { label: "Small", priceDelta: 0 },
            { label: "Medium", priceDelta: 200 },
            { label: "Large", priceDelta: 400 },
          ],
        },
      ],
    },
    {
      cat: "Grooming & Trimming",
      name: "Breed Cut",
      description: "Custom breed-specific grooming and styling.",
      price: 1499,
      rating: 4.9,
      images: [
        "https://images.unsplash.com/photo-1551717743-49959800b1f6?w=800",
      ],
    },
    {
      cat: "Nail Care",
      name: "Nail Trim",
      description: "Safe nail trimming and filing.",
      price: 199,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1561037404-61cd46aa615b?w=800",
      ],
    },
    {
      cat: "Nail Care",
      name: "Nail Grinding",
      description: "Professional nail grinding for smooth finish.",
      price: 299,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1551717743-49959800b1f6?w=800",
      ],
    },
    {
      cat: "Ear & Teeth",
      name: "Ear Cleaning",
      description: "Gentle ear cleaning to remove dirt and wax.",
      price: 249,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800",
      ],
    },
    {
      cat: "Ear & Teeth",
      name: "Teeth Cleaning",
      description: "Dental care to maintain oral hygiene.",
      price: 399,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=800",
      ],
    },
    {
      cat: "Spa & Add-ons",
      name: "Flea & Tick Treatment",
      description: "Safe and effective flea and tick treatment.",
      price: 599,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800",
      ],
    },
    {
      cat: "Spa & Add-ons",
      name: "De-shedding Treatment",
      description: "Reduces shedding and promotes healthy coat.",
      price: 699,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=800",
      ],
    },
    {
      cat: "Packages",
      name: "Complete Spa Package",
      description: "Bath, grooming, nails, ears, teeth and spa treatment.",
      price: 1999,
      discountPrice: 1799,
      rating: 5.0,
      badges: ["Save 10%"],
      images: [
        "https://images.unsplash.com/photo-1518717758536-85ae29035b6d?w=800",
      ],
    },
  ],
};

// ==================== Laundry ====================
export const LAUNDRY_TEMPLATE = {
  label: "Laundry & Dry Cleaning",
  labelKey: "laundry",
  industryGroups: ["everyday"],
  isServiceTemplate: true,
  theme: {
    primaryColor: "#15803d",
    accentColor: "#86efac",
    bgTint: "#f0fdf4",
    banner:
      "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=1600&q=80",
  },
  categories: [
    { name: "Wash & Fold", icon: "👕" },
    { name: "Dry Cleaning", icon: "🧥" },
    { name: "Ironing", icon: "🧺" },
    { name: "Shoes & Bags", icon: "👟" },
    { name: "Home Linen", icon: "🛏️" },
    { name: "Packages", icon: "📦" },
  ],
  products: [
    {
      cat: "Wash & Fold",
      name: "Wash & Fold (per kg)",
      description: "Washing, drying and folding of everyday clothes.",
      price: 49,
      rating: 4.8,
      badges: ["Popular"],
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
      variants: [
        {
          name: "Weight",
          options: [
            { label: "Up to 3 kg", priceDelta: 0 },
            { label: "3-5 kg", priceDelta: 49 },
            { label: "5-10 kg", priceDelta: 149 },
          ],
        },
      ],
    },
    {
      cat: "Dry Cleaning",
      name: "Shirt Dry Clean",
      description: "Professional dry cleaning for shirts.",
      price: 149,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
    },
    {
      cat: "Dry Cleaning",
      name: "Suit/Blazer Dry Clean",
      description: "Premium dry cleaning for suits and blazers.",
      price: 399,
      rating: 4.9,
      images: [
        "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?w=800",
      ],
    },
    {
      cat: "Ironing",
      name: "Ironing (per piece)",
      description: "Crisp ironing for your garments.",
      price: 29,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
    },
    {
      cat: "Shoes & Bags",
      name: "Shoe Cleaning",
      description: "Deep cleaning and restoration for shoes.",
      price: 299,
      rating: 4.8,
      images: [
        "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=800",
      ],
    },
    {
      cat: "Home Linen",
      name: "Bedsheet Cleaning",
      description: "Washing and ironing of bedsheets and covers.",
      price: 199,
      rating: 4.7,
      images: [
        "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=800",
      ],
    },
    {
      cat: "Packages",
      name: "Weekly Laundry Package",
      description: "Regular weekly pickup and delivery service.",
      price: 999,
      discountPrice: 899,
      rating: 4.9,
      badges: ["Save 10%"],
      images: [
        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800",
      ],
    },
  ],
};
