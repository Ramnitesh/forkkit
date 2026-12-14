/*
 * Bakery, hotel and boutique pages.
 * Merged into industryLandingPages by lib/marketing/industry-landing-data.js.
 */

export const BAKERY_STAY_PAGES = {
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
      message: `*New Order - Royal Bakery*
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
    - ₹1,199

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
      "Show your rooms, dates, availability and booking information in one simple storefront - with customer communication through WhatsApp.",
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
      message: `*New Room Booking - Lakeview Stay*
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
      message: `*New Enquiry - The Style Studio*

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
};
