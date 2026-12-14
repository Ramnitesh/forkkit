import { INDUSTRIES } from "@/lib/business/industries";

/*
 * Product / use-case pages: /whatsapp-ordering, /pricing, /features, ...
 * Each gets its own page.jsx under app/ + FAQ JSON-LD via InfoPage.
 */

export const USE_CASES = [
  {
    slug: "whatsapp-ordering",
    title: "WhatsApp Ordering System for Local Businesses | Indocia",
    description:
      "Turn WhatsApp into a proper ordering channel. Customers order from your storefront link; structured orders with items, prices and delivery details land in your chat.",
    h1: "WhatsApp ordering for local businesses",
    lead: "Your customers already use WhatsApp. Indocia turns it into an ordering channel - customers finish the order on your storefront, and a complete, structured message arrives in your chat.",
    sections: [
      {
        h2: "How WhatsApp ordering works",
        body: [
          "You share one link - in your Instagram bio, WhatsApp status, Google profile or as a QR code at your counter. The customer opens it and sees your products or services exactly as you listed them: photos, prices, sizes, availability.",
          "They add items, choose delivery or pickup, pick a time and send. Only then does WhatsApp open with a pre-filled order message - items, quantities, totals, address and timing included - addressed to your business number.",
        ],
      },
      {
        h2: "Why structured orders beat chat",
        list: [
          "No more “how much is the 1 kg one?” - prices were already visible",
          "No missing addresses or delivery times - the form required them",
          "No screenshots with circles drawn on them - items arrive as text",
          "No new app for your team - orders land in WhatsApp Business",
          "No orders lost in personal groups - one business number for everything",
        ],
        body: [
          "The customer gets a faster, calmer buying experience. You get messages you can answer in one reply instead of ten.",
        ],
      },
      {
        h2: "Works for every kind of business",
        body: [
          "Bakeries take cake orders with sizes and messages. Restaurants take menu orders for pickup or delivery. Tiffin services collect weekly plans. Local shops capture product enquiries. Spas, salons and gyms send booking requests the same way - structured before they arrive.",
        ],
      },
    ],
    faq: [
      {
        q: "Do my customers need to install anything?",
        a: "No. Your storefront opens in any phone browser, and the order arrives in the WhatsApp your business already uses. Nothing to install on either side.",
      },
      {
        q: "Is WhatsApp ordering free?",
        a: "Yes. Indocia's free forever plan includes your storefront and WhatsApp orders. There is no credit card required to start.",
      },
      {
        q: "Can I turn ordering off and just show my products?",
        a: "Yes. Some businesses use the storefront as a catalogue with enquiries only. You control what customers can do from your dashboard.",
      },
      {
        q: "Does it work for bookings as well as orders?",
        a: "Yes. Service businesses use the same flow for appointments: pick a service, pick a time, and the request arrives on WhatsApp ready to confirm.",
      },
    ],
    cta: {
      title: "Start taking orders on WhatsApp.",
      description: "Free forever plan. No credit card. Live in 60 seconds.",
      button: "Create my storefront",
    },
  },

  {
    slug: "online-booking",
    title: "Online Booking System for Salons, Hotels & Gyms | Indocia",
    description:
      "Let customers book appointments, rooms and classes online. Booking requests with service, date and time arrive on WhatsApp - free forever plan.",
    h1: "Online booking that ends the phone tag",
    lead: "Every missed call is a missed appointment. With Indocia, customers pick the service, date and available time themselves - and the request arrives on your WhatsApp ready to confirm.",
    sections: [
      {
        h2: "How online booking works",
        body: [
          "Share your storefront link. The customer opens it, sees your services or rooms with prices and durations, picks an available slot and sends the booking request.",
          "It arrives on your WhatsApp with everything attached - service, date, time, duration and customer contact. You reply to confirm, and the booking is set.",
        ],
      },
      {
        h2: "Built for businesses that run on schedules",
        body: [
          "Salons and spas manage stylists and chairs. Hotels manage rooms and dates. Gyms manage classes and trainers. Pet grooming manages durations by breed. The availability you set is what customers see - which is what keeps double bookings rare.",
        ],
        list: [
          "Working hours and closed days set once",
          "Service durations visible before the customer picks a slot",
          "Requests, not instant confirmations - you stay in control",
          "Confirmations and reminders happen in the same WhatsApp thread",
        ],
      },
      {
        h2: "Fewer calls, fuller calendar",
        body: [
          "The phone still rings - but now it rings for new customers, not for reschedules. Routine bookings happen through the link at any hour, including when your team is with a client.",
        ],
      },
    ],
    faq: [
      {
        q: "Can customers book outside working hours?",
        a: "Yes. Your storefront is open 24/7. Requests that arrive overnight are waiting on your WhatsApp in the morning.",
      },
      {
        q: "How does the system prevent double bookings?",
        a: "Slots are shown based on the schedule and availability you maintain, which reduces overlap. You still confirm every request, so the final call is always yours.",
      },
      {
        q: "Which businesses can use online booking?",
        a: "Salons, spas, pet grooming studios, gyms, hotels, guest houses, coworking spaces and any business that runs on appointments or reservations.",
      },
      {
        q: "Can customers reschedule?",
        a: "Reschedules happen as a WhatsApp conversation - the original booking details are already in the thread, so changes are quick to confirm.",
      },
    ],
    cta: {
      title: "Fill your calendar with online bookings.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Set up booking",
    },
  },

  {
    slug: "website-builder",
    title: "Business Website Builder - Live in 60 Seconds | Indocia",
    description:
      "Build a business website without a developer. Industry templates, product catalogue, mobile-first - live in 60 seconds with a free forever plan.",
    h1: "A website builder for businesses that sell",
    lead: "Not a blank canvas with 400 settings. Indocia gives you an industry-ready storefront - add your products or services, set your prices, share your link. That is the whole website.",
    sections: [
      {
        h2: "Start from your industry, not from scratch",
        body: [
          "Pick your business type - bakery, salon, restaurant, hotel, boutique, florist or any of the industries we support. The structure, sections and booking or ordering flow arrive pre-built for how your business actually works.",
          "You replace the demo products with yours, change the name and photos, and the site is ready. Most businesses finish their storefront during one cup of tea.",
        ],
      },
      {
        h2: "What every Indocia website includes",
        list: [
          "Mobile-first design - most of your customers are on phones",
          "Product or service catalogue with photos, prices and variants",
          "Ordering or booking flow wired to your WhatsApp",
          "Shareable link for Instagram, Google and QR codes",
          "Automatic social preview when your link is shared",
          "Fast hosting - no plugins, no updates, no maintenance",
        ],
      },
      {
        h2: "A website should do something",
        body: [
          "Brochure websites get visited; storefronts get orders. Every Indocia site has a job to do - take the order, capture the booking, start the conversation. That focus is why a 60-second setup beats a six-week redesign.",
        ],
      },
    ],
    faq: [
      {
        q: "Do I need a developer or a designer?",
        a: "No. Templates are built per industry and everything is edited from simple forms. If you can fill a form, you can build your site.",
      },
      {
        q: "Do I need to buy hosting or a domain?",
        a: "Your storefront lives on an Indocia address immediately - no hosting to buy or maintain. You can point your own domain later if you have one.",
      },
      {
        q: "Can I update the site after it is live?",
        a: "Yes - change products, prices, photos and hours any time from your dashboard, and the site updates instantly.",
      },
      {
        q: "Is there a free plan?",
        a: "Yes, the free forever plan includes the storefront and core ordering or booking. No credit card is required to start.",
      },
    ],
    cta: {
      title: "Build your website in 60 seconds.",
      description: "Free forever plan. No credit card. No developer.",
      button: "Start free",
    },
  },

  {
    slug: "features",
    title: "Features - Storefront, Orders, Bookings & Loyalty | Indocia",
    description:
      "Everything Indocia includes: online storefront, catalogue, WhatsApp orders and bookings, cart, invoices, inventory, loyalty wallet, memberships, referrals, team and multi-outlet.",
    h1: "Everything your business needs to run online",
    lead: "A storefront is the start. Behind it: orders, bookings, invoices, inventory, customers, loyalty and a team - all managed from one dashboard.",
    sections: [
      {
        h2: "Sell and take bookings",
        list: [
          "Online storefront with your products, services, photos and prices",
          "WhatsApp ordering with delivery, pickup and custom details",
          "Appointment and room booking with availability",
          "Shopping cart and checkout for prepayment-style flows",
        ],
      },
      {
        h2: "Run the day",
        list: [
          "Order and booking management with statuses",
          "Invoices for orders and customers",
          "Inventory tracking so sold-out items stop selling",
          "Customer list with order history",
          "Team logins so staff are not sharing one password",
        ],
      },
      {
        h2: "Grow repeat business",
        list: [
          "Loyalty wallet and points that bring customers back",
          "Memberships and subscription-style plans",
          "Referral rewards for customers who bring friends",
          "Marketing resources and Google review QR codes",
          "Multi-outlet management for businesses with more than one location",
        ],
        body: [
          "Everything works on the free plan to start. Paid plans unlock scale - more outlets, deeper inventory and larger teams.",
        ],
      },
    ],
    faq: [
      {
        q: "Does Indocia take a commission on orders?",
        a: "No. Orders arrive on your WhatsApp and settle between you and your customer. Indocia charges for the software, not a cut of your sales.",
      },
      {
        q: "Can my staff use the dashboard too?",
        a: "Yes. Team logins let staff manage orders and catalogue without access to billing or settings.",
      },
      {
        q: "Does it handle inventory?",
        a: "Yes. Track stock as orders come in, and out-of-stock items stop being orderable automatically.",
      },
      {
        q: "Can I manage multiple outlets?",
        a: "Yes. Multi-outlet businesses manage locations, staff and orders from one account.",
      },
    ],
    cta: {
      title: "Try every feature free.",
      description: "Free forever plan. No credit card. Upgrade only for scale.",
      button: "Start free",
    },
  },

  {
    slug: "pricing",
    title: "Pricing - Free Forever Plan | Indocia",
    description:
      "Indocia is free to start: storefront, catalogue and WhatsApp orders on the free forever plan. Paid plans add outlets, staff, inventory and loyalty. No credit card.",
    h1: "Simple pricing that starts at zero",
    lead: "Create your storefront, take orders and bookings, and stay on the free plan for as long as you like. Upgrade only when your business outgrows it.",
    sections: [
      {
        h2: "Free forever plan",
        list: [
          "Your online storefront with products or services",
          "WhatsApp orders and booking requests",
          "Shareable link and QR codes",
          "No credit card, no trial clock",
        ],
        body: [
          "The free plan is genuinely usable - it is built for businesses taking their first orders online, not as a demo that expires.",
        ],
      },
      {
        h2: "Paid plans add scale",
        list: [
          "Multiple outlets and larger teams",
          "Deeper inventory and reporting",
          "Loyalty wallet, memberships and referrals",
          "Higher catalogue and order limits",
        ],
        body: [
          "Pricing is per business, not per order - your margin is yours. Plans are billed through the dashboard and can be cancelled any time.",
        ],
      },
      {
        h2: "No surprises",
        body: [
          "No setup fee, no commission on orders, no hidden charges for customers checking out. You see what a plan includes before you pay a rupee - and the free plan keeps working if you decide not to upgrade.",
        ],
      },
    ],
    faq: [
      {
        q: "Is the free plan really free forever?",
        a: "Yes. It does not expire and does not require a credit card. It includes your storefront and WhatsApp ordering or bookings.",
      },
      {
        q: "Does Indocia charge commission on my sales?",
        a: "No. Indocia never takes a percentage of your orders - you keep your margins and pay only for the software.",
      },
      {
        q: "Can I upgrade or downgrade later?",
        a: "Yes. Plans change from your dashboard whenever your business needs more - or less.",
      },
      {
        q: "How do I pay?",
        a: "Plans are paid through the dashboard with standard online payment methods, and invoices are available in your account.",
      },
    ],
    cta: {
      title: "Start on the free plan.",
      description: "No credit card. Upgrade only when you need to.",
      button: "Create my storefront",
    },
  },

  {
    slug: "order-management",
    title: "Order Management for WhatsApp Businesses | Indocia",
    description:
      "Manage incoming orders in one place: statuses, invoices, inventory and customer details - while orders still arrive on WhatsApp. Free forever plan.",
    h1: "Order management without the chaos",
    lead: "Orders arrive structured on WhatsApp - and live in your dashboard with statuses, invoices and stock updates, so nothing gets missed during the evening rush.",
    sections: [
      {
        h2: "Every order in one view",
        body: [
          "New orders appear in your dashboard with items, totals, customer contact and delivery or pickup details. Move them through statuses as you confirm, prepare and deliver - so anyone on your team can see what is pending at a glance.",
        ],
      },
      {
        h2: "Stock that keeps up",
        list: [
          "Inventory counts drop as orders come in",
          "Sold-out items stop being orderable automatically",
          "Low-stock visibility before you run out mid-service",
        ],
      },
      {
        h2: "Invoices and customers",
        body: [
          "Raise invoices for orders and keep a customer list with order history. When a regular orders again, you already know what they usually take - the kind of small edge that keeps repeat customers coming back.",
        ],
      },
    ],
    faq: [
      {
        q: "Do orders still arrive on WhatsApp?",
        a: "Yes - WhatsApp stays your primary inbox. The dashboard mirrors orders so nothing gets lost in a busy chat.",
      },
      {
        q: "Can more than one person manage orders?",
        a: "Yes. Team logins let staff handle orders and inventory while billing stays with the owner.",
      },
      {
        q: "Does it track inventory automatically?",
        a: "Yes. Stock counts update as orders are placed, and out-of-stock items stop being orderable.",
      },
      {
        q: "Can I export my orders?",
        a: "Invoices and order records are available in your account for accounting and reporting.",
      },
    ],
    cta: {
      title: "Get your orders under control.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Start free",
    },
  },

  {
    slug: "loyalty-wallet",
    title: "Loyalty Wallet & Rewards for Local Businesses | Indocia",
    description:
      "Reward repeat customers with a digital loyalty wallet - cashback and points that come back to your business, delivered on WhatsApp. Free forever plan.",
    h1: "A loyalty wallet your customers actually use",
    lead: "Plastic cards get lost. A digital wallet lives in your customer's phone and updates on WhatsApp - every rupee of cashback comes back to you.",
    sections: [
      {
        h2: "How the wallet works",
        body: [
          "Give customers cashback or points on each purchase. The balance is stored against their account and shows up when they next open your storefront - a visible reason to come back instead of trying somewhere new.",
        ],
        list: [
          "Cashback percentages or fixed rewards you control",
          "Balance visible to the customer, not just to you",
          "Redemption applied on the next order or booking",
          "Updates delivered on WhatsApp - no app to install",
        ],
      },
      {
        h2: "Why wallet beats discounts",
        body: [
          "A discount sells today; wallet balance sells next month too. Because the reward only pays out when the customer returns, it costs you only when it works.",
        ],
      },
      {
        h2: "Pairs with points and referrals",
        body: [
          "The same system runs points-based programmes and referral rewards - customers earn for buying and for bringing friends, and it all shows up in one place.",
        ],
      },
    ],
    faq: [
      {
        q: "Do customers need another app?",
        a: "No. Their balance lives in your storefront and updates arrive on WhatsApp - nothing new to install.",
      },
      {
        q: "Can I choose the reward rules?",
        a: "Yes. You set the cashback or points rules that make sense for your margins.",
      },
      {
        q: "Can I run points and cashback together?",
        a: "The loyalty system supports wallet cashback, points and referral rewards - configure what fits your business.",
      },
      {
        q: "Is there an extra cost?",
        a: "Loyalty features are part of Indocia's plans and the free plan lets you start simply. See pricing for what each plan includes.",
      },
    ],
    cta: {
      title: "Reward your regulars.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Start free",
    },
  },

  {
    slug: "membership",
    title: "Memberships & Subscription Plans for Local Businesses | Indocia",
    description:
      "Sell memberships and recurring plans - gyms, salons, coworking, tiffin services. Customers join on your storefront; you manage it from your dashboard.",
    h1: "Memberships that make revenue predictable",
    lead: "Monthly plans turn one-time buyers into a recurring base. Define the plan, share the link, and let customers join - while you manage members from one dashboard.",
    sections: [
      {
        h2: "Plans for every model",
        body: [
          "Gyms sell monthly access. Salons sell grooming packages. Tiffin services sell weekly and monthly meal plans. Coworking spaces sell desk memberships. If your business has customers who buy the same thing repeatedly, a membership fits.",
        ],
      },
      {
        h2: "How members join",
        list: [
          "Plans displayed with price, duration and what is included",
          "Customers join from your storefront link",
          "Joining and renewals confirmed on WhatsApp",
          "Member list and status visible in your dashboard",
        ],
      },
      {
        h2: "Predictable revenue, better retention",
        body: [
          "Memberships front-load the relationship: the customer has already paid, so the habit forms around your business. And because renewal dates are visible, you can reach out before they lapse - not after.",
        ],
      },
    ],
    faq: [
      {
        q: "Can I define my own plan types?",
        a: "Yes - set names, prices, durations and inclusions to match how your business already sells.",
      },
      {
        q: "Do I need to collect payments online?",
        a: "You can collect payments however you already do - online or in person - and record memberships in your dashboard.",
      },
      {
        q: "Which businesses use memberships?",
        a: "Gyms, fitness studios, salons, spas, coworking spaces, tiffin services and any business with repeat-use customers.",
      },
      {
        q: "Can I see who is about to expire?",
        a: "Yes. The member list with plan status is in your dashboard, so renewals can be chased before they lapse.",
      },
    ],
    cta: {
      title: "Launch your membership programme.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Start free",
    },
  },

  {
    slug: "referrals",
    title: "Customer Referral Program for Local Businesses | Indocia",
    description:
      "Turn happy customers into a referral channel - reward both the referrer and the new customer, tracked automatically. Free forever plan from Indocia.",
    h1: "Referral rewards that bring the right customers",
    lead: "The customers who love you already know people like them. Give them a reason and a link - and reward both sides when a referral turns into an order.",
    sections: [
      {
        h2: "How the referral flow works",
        body: [
          "Each customer gets a shareable referral link. When a new customer orders through it, both sides earn a reward - credit in the wallet, points, or a discount on the next purchase.",
        ],
        list: [
          "Unique links, so credit goes to the right person",
          "Rewards for both referrer and new customer",
          "Automatic tracking - no spreadsheets",
          "Reward updates delivered on WhatsApp",
        ],
      },
      {
        h2: "Referrals beat advertising",
        body: [
          "A recommendation from a friend arrives with trust already attached. For local businesses, that trust converts better than any ad - and the reward you pay only happens after the sale.",
        ],
      },
      {
        h2: "Plays well with loyalty",
        body: [
          "Referrals, wallet cashback and points run on the same customer record, so your regulars earn for buying and for bringing friends - without juggling separate systems.",
        ],
      },
    ],
    faq: [
      {
        q: "Do I need to track referrals manually?",
        a: "No. Links are tracked automatically and rewards are applied to the right customer account.",
      },
      {
        q: "What do referrers get?",
        a: "You choose - wallet credit, points or discounts. Whatever fits your margins.",
      },
      {
        q: "Can I turn the programme off?",
        a: "Yes. Referrals are a feature you enable when you are ready, and you control the rules.",
      },
      {
        q: "Is there an extra charge?",
        a: "No. Referral tools are part of Indocia's plans - see pricing for what each includes.",
      },
    ],
    cta: {
      title: "Start your referral programme.",
      description: "Free forever plan. No credit card. Setup in minutes.",
      button: "Start free",
    },
  },

  {
    slug: "multi-outlet",
    title: "Multi-Outlet Business Management Software | Indocia",
    description:
      "Run several outlets from one account - locations, staff, inventory and orders in one dashboard, with a storefront per outlet. Free to start.",
    h1: "One account. Every outlet.",
    lead: "More locations should mean more control, not more logins. Indocia keeps outlets, staff, stock and orders in one dashboard - while each location keeps its own storefront.",
    sections: [
      {
        h2: "What you manage centrally",
        list: [
          "Outlets with their own details, hours and catalogues",
          "Staff logins scoped to each location",
          "Orders and bookings per outlet, visible in one place",
          "Inventory across locations without duplicate spreadsheets",
        ],
      },
      {
        h2: "Storefronts that stay local",
        body: [
          "Each outlet can have its own shareable storefront, so a customer in one neighbourhood sees the right menu, stock and hours - instead of a generic page that is half wrong for them.",
        ],
      },
      {
        h2: "Built to grow into",
        body: [
          "Start with one outlet on the free plan. When the second opens, add it to the same account - your workflows, catalogue structure and team habits move with you. No migration, no new software.",
        ],
      },
    ],
    faq: [
      {
        q: "How many outlets can I add?",
        a: "The number depends on your plan - the free plan starts with one, and paid plans are built for growing footprints.",
      },
      {
        q: "Can staff see other outlets' data?",
        a: "No. Team logins can be scoped so each location's staff only see what they need.",
      },
      {
        q: "Does each outlet get its own link?",
        a: "Yes. Each outlet can have its own storefront link for local sharing and QR codes.",
      },
      {
        q: "Can I move between plans as I grow?",
        a: "Yes. Upgrade or downgrade from your dashboard whenever your outlet count changes.",
      },
    ],
    cta: {
      title: "Run every outlet from one place.",
      description: "Start free. Add outlets as you grow.",
      button: "Start free",
    },
  },
];

export function getUseCase(slug) {
  return USE_CASES.find((page) => page.slug === slug) || null;
}

export function useCasePaths() {
  return USE_CASES.map((page) => `/${page.slug}`);
}

export function popularIndustryLinks(limit = 8) {
  return INDUSTRIES.slice(0, limit).map((industry) => ({
    href: `/${industry.slug}`,
    label: industry.label,
    icon: industry.icon,
  }));
}
