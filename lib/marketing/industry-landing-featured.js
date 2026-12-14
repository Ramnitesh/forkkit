/*
 * Home, salon and restaurant pages.
 * Merged into industryLandingPages by lib/marketing/industry-landing-data.js.
 */

export const FEATURED_PAGES = {
  home: {
    slug: "home",
    badge: "India's simplest way to sell on WhatsApp",
    title: "Your business.",
    titleAccent: "Online in 60 seconds.",
    description:
      "Beautiful online storefronts for local businesses. Customers browse, order or book - and you stay connected through WhatsApp.",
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
        "Keep using WhatsApp - no new app to learn",
        "Customers see prices, discounts and availability upfront",
        "Fewer missed enquiries, cleaner order details",
      ],
      message: `*New Order - Royal Bakery*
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
    - ₹1,199

*Total:* ₹1,199`,
    },

    demos: {
      title: "See it in action.",
      description: "Real storefronts running on Indocia right now.",
      emptyText: "Demo storefronts are being prepared.",
      limit: 4,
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
      message: `*New Appointment - Glow Studio*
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
      message: `*New Order - Sunrise Café*
Order ID: SC7P42

*Customer:* Aarav Sharma
*Phone:* +91 98xxxx1234
*Mode:* 🚚 Delivery
*Scheduled:* Sat 7:00 PM

*Items:*
  • 2 × Paneer Burger - ₹498
  • 1 × Cappuccino - ₹160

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
};
