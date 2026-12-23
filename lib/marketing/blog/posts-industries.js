/*
 * Industry blog posts: metadata and body in one plain-data list.
 * index.js publishes the metadata; content-industries.jsx renders the body.
 *
 * body = { intro: [paragraph], sections: [{ h, p?, items? }], link: { href, label, after } }
 * Keep publishedAt ISO-dated (it is emitted as datePublished in JSON-LD).
 */

export const INDUSTRY_POSTS = [
  {
    slug: "clinic-online-appointment-booking",
    title: "Online Appointment Booking for Clinics: Fewer Calls, Fewer No-Shows",
    description:
      "Front desks lose hours to phone calls about timings and fees. See how a clinic can let patients book a slot online and send complete requests to WhatsApp.",
    publishedAt: "2026-11-24",
    tags: ["Clinics", "Appointments"],
    related: ["/clinic", "/online-booking", "/whatsapp-ordering"],
    body: {
      intro: [
        "Ask any clinic receptionist what fills the day and the answer is the phone: 'Is the doctor in today?', 'What is the fee?', 'Is there a slot after 5?'. Each call takes a few minutes, and most of them ask the same four questions.",
      ],
      sections: [
        {
          h: "Answer the common questions before they are asked",
          items: [
            "Doctors, specialities and visit types on one page",
            "Consultation fees and how long a visit takes",
            "Clinic days, hours and address with a map link",
            "A booking link patients can open from Google, Instagram or WhatsApp",
          ],
        },
        {
          h: "Collect what the front desk needs, and nothing more",
          p: "A good booking request carries the patient's name, phone number, visit type and preferred time. Keep medical details for the consultation itself. There is no need to ask for symptoms or reports in a booking form, and patients appreciate that restraint.",
        },
        {
          h: "Confirm on WhatsApp",
          p: "When the request arrives complete, confirming is a single message with the date, time and doctor. A short reminder the day before helps patients arrive on time and keeps the schedule predictable.",
        },
      ],
      link: { href: "/clinic", label: "clinic booking page", after: "shows the full patient flow." },
    },
  },
  {
    slug: "dental-clinic-appointment-reminders",
    title: "Dental Clinic Appointments: Reminders, Recalls and Fewer Missed Visits",
    description:
      "Dental care runs on repeat visits - cleanings, check-ups and treatment plans. How a dental clinic can book online, send reminders and bring patients back on time.",
    publishedAt: "2026-11-26",
    tags: ["Clinics", "Dental"],
    related: ["/clinic", "/online-booking", "/loyalty-wallet"],
    body: {
      intro: [
        "A dental practice depends on patients returning: a cleaning every six months, a review after a procedure, the next stage of a treatment plan. Missed or forgotten visits quietly reduce both patient health and clinic income.",
      ],
      sections: [
        {
          h: "Make booking a one-tap job",
          p: "List your services with clear fees and duration - check-up, scaling, whitening, consultation for braces. When patients can choose a service and a slot themselves, the request reaches the clinic already complete.",
        },
        {
          h: "Use reminders that feel helpful",
          items: [
            "A confirmation message right after booking",
            "A reminder the evening before, with the clinic address",
            "A friendly recall about six months after a cleaning",
            "A follow-up check-in a few days after a procedure",
          ],
        },
        {
          h: "Keep patient history in one place",
          p: "Saved customer records mean the front desk can see the last visit and the type of service before the patient arrives, so the visit starts smoothly.",
        },
      ],
      link: { href: "/clinic", label: "clinic storefront", after: "can be live on a shareable link in an afternoon." },
    },
  },
  {
    slug: "website-for-doctors-and-clinics-india",
    title: "Website for a Doctor or Clinic in India: What Patients Look For",
    description:
      "Patients search before they call. A practical checklist for a doctor or clinic website: what to show, what to leave out and how to get found on Google.",
    publishedAt: "2026-11-28",
    tags: ["Clinics", "Websites", "SEO"],
    related: ["/clinic", "/website-builder", "/online-booking"],
    body: {
      intro: [
        "When someone needs a doctor nearby, they search on their phone. A clinic that shows up with clear information and an easy way to book wins the call over one that has only a phone number.",
      ],
      sections: [
        {
          h: "What a clinic website needs",
          items: [
            "Doctor names, qualifications and specialities",
            "Services and consultation fees",
            "Address, landmark, opening days and hours",
            "A phone number, a WhatsApp link and an appointment button",
          ],
        },
        {
          h: "What to leave out",
          p: "Avoid before-and-after claims, guaranteed outcomes or anything that reads like an advertisement for a cure. Medical councils have rules on how doctors may advertise; check yours, and keep the site informative rather than promotional.",
        },
        {
          h: "Help Google and patients find you",
          p: "Use your area in the page text, keep your hours and address consistent with your Google Business profile, and share the booking link from there. A fast, mobile-friendly page matters more than a fancy design.",
        },
      ],
      link: { href: "/website-builder", label: "website builder", after: "gets a clinic online without a developer." },
    },
  },
  {
    slug: "cafe-online-ordering-and-loyalty",
    title: "Café Online Ordering: Order-Ahead, Table Menus and Regulars Who Return",
    description:
      "Cafés win on repeat customers. How to combine a QR table menu, order-ahead on WhatsApp and a simple loyalty reward without extra apps.",
    publishedAt: "2026-11-30",
    tags: ["Cafés", "Online ordering", "Loyalty"],
    related: ["/cafe", "/loyalty-wallet", "/whatsapp-ordering"],
    body: {
      intro: [
        "A café sells a small ticket many times a day, which means speed and repeat visits matter more than anything. The tools that help are simple: a menu people can open on their phone, an order-ahead option for the morning rush, and a reason to come back.",
      ],
      sections: [
        {
          h: "A menu that works on every phone",
          p: "Put your drinks, food and add-ons online with photos and prices. Mark sold-out items so customers never order something you cannot make.",
        },
        {
          h: "Order-ahead for the rush",
          p: "Office workers will order a coffee and a sandwich for 9:15 if they know it will be ready. Let them choose a pickup time and the order arrives on WhatsApp with the details.",
        },
        {
          h: "Give regulars a reason",
          items: [
            "Points or wallet credit on every purchase",
            "A free drink after a set number of visits",
            "Referral rewards when a regular brings a friend",
          ],
        },
      ],
      link: { href: "/cafe", label: "café storefront", after: "to see menus, ordering and bookings together." },
    },
  },
  {
    slug: "ice-cream-parlour-online-orders",
    title: "Ice Cream Parlour Online Orders: Flavours, Party Tubs and Pre-Orders",
    description:
      "Summers and celebrations drive ice cream demand. How a parlour can show flavours, take party-tub pre-orders and deliver without a marketplace app.",
    publishedAt: "2026-12-01",
    tags: ["Ice cream", "Online ordering"],
    related: ["/ice-cream", "/whatsapp-ordering", "/blog/qr-codes-for-shops"],
    body: {
      intro: [
        "Ice cream is an impulse buy at the counter and a planned purchase at a birthday. An online storefront helps with both: it shows what is in the freezer today and lets customers reserve a party order days ahead.",
      ],
      sections: [
        {
          h: "Show flavours people can picture",
          p: "Good photos, a short description and a price per scoop, cup or tub. Highlight seasonal and sold-out flavours so the menu always matches the freezer.",
        },
        {
          h: "Make pre-orders easy",
          items: [
            "Tubs and cakes with sizes and flavour choices",
            "A date and time picked by the customer",
            "Notes for names, candles or dietary needs",
            "Clear lead time, for example one day for party orders",
          ],
        },
        {
          h: "Handle delivery sensibly",
          p: "Set a delivery radius and a small fee, and promise a time window you can keep. Melted orders cost more in goodwill than they save in sales.",
        },
      ],
      link: { href: "/ice-cream", label: "ice cream parlour page", after: "has the full flow." },
    },
  },
  {
    slug: "florist-online-orders-occasions",
    title: "Florist Online Orders: Bouquets, Occasions and Same-Day Delivery",
    description:
      "Flowers are bought for occasions - birthdays, anniversaries, festivals. How a florist can take structured orders with messages, dates and delivery details.",
    publishedAt: "2026-12-03",
    tags: ["Florists", "Online ordering"],
    related: ["/florist", "/gift-shop", "/whatsapp-ordering"],
    body: {
      intro: [
        "Florist orders carry more detail than most: who the flowers are for, where they go, by when, and what the card should say. When that arrives piecemeal over chat, mistakes happen. When it arrives in one structured order, they do not.",
      ],
      sections: [
        {
          h: "Organise by occasion, not only by flower",
          p: "Customers search for 'birthday bouquet' or 'anniversary roses' more often than a species. Group arrangements by occasion and price band.",
        },
        {
          h: "Capture the details that matter",
          items: [
            "Recipient name, phone and delivery address",
            "Delivery date and a time window",
            "A card message, entered by the customer",
            "Add-ons: chocolates, teddy, vase, balloons",
          ],
        },
        {
          h: "Plan around peak days",
          p: "Valentine's Day, Mother's Day and festival weeks flood you with orders. Open pre-orders early, cap the number of slots per day and tell customers the cut-off time.",
        },
      ],
      link: { href: "/florist", label: "florist storefront", after: "shows occasions and delivery slots." },
    },
  },
  {
    slug: "boutique-online-catalogue-whatsapp",
    title: "Boutique Online Catalogue: Sell Sarees, Kurtis and Outfits from a Link",
    description:
      "Boutique customers want to see new arrivals, sizes and prices before they visit. How to build a catalogue that turns Instagram views into WhatsApp orders.",
    publishedAt: "2026-12-05",
    tags: ["Boutiques", "Catalogue", "Instagram"],
    related: ["/boutique", "/blog/instagram-bio-link-for-shops", "/whatsapp-ordering"],
    body: {
      intro: [
        "A boutique's stock changes weekly, and customers follow it on Instagram. The gap is what happens after a customer likes a post: scrolling for a price, asking for a size, waiting for a reply. A catalogue closes that gap.",
      ],
      sections: [
        {
          h: "Build a catalogue customers can browse",
          items: [
            "Several photos per item, including a close-up of the fabric",
            "Sizes and colours as choices, not as a conversation",
            "Clear prices and an 'out of stock' marker",
            "Collections such as New arrivals, Festive and Under ₹1,999",
          ],
        },
        {
          h: "Turn enquiries into orders",
          p: "Every product page should have a button that sends the item, size and colour straight to your WhatsApp. Customers ask the real questions, and you confirm instead of explaining.",
        },
        {
          h: "Keep the catalogue fresh",
          p: "Add new arrivals the day they land and remove sold items. A catalogue that matches the shelf builds trust.",
        },
      ],
      link: { href: "/boutique", label: "boutique page", after: "shows catalogues with sizes and variants." },
    },
  },
  {
    slug: "gift-shop-festive-hampers-online",
    title: "Gift Shop Online: Festive Hampers, Custom Gifts and Bulk Orders",
    description:
      "Gift shops live on seasons - Diwali, Rakhi, weddings, corporate gifting. How to show hampers, take custom orders and handle bulk requests online.",
    publishedAt: "2026-12-07",
    tags: ["Gift shops", "Online ordering"],
    related: ["/gift-shop", "/florist", "/whatsapp-ordering"],
    body: {
      intro: [
        "Gift buyers are often in a hurry and unsure what to pick. A storefront that shows ready-made hampers at clear price points removes most of that uncertainty and lets you focus on the special requests.",
      ],
      sections: [
        {
          h: "Sell hampers by price and occasion",
          p: "Offer collections at fixed budgets - under ₹500, ₹1,000, ₹2,500 - and by occasion: festivals, weddings, baby showers, thank-you gifts.",
        },
        {
          h: "Make customisation simple",
          items: [
            "Name or message for the card",
            "Choice of wrapping and ribbon",
            "Delivery to a different address from the buyer",
            "A delivery date, with a note on lead times",
          ],
        },
        {
          h: "Prepare for bulk and corporate orders",
          p: "A short enquiry flow for quantities above a threshold lets businesses request a quote with the quantity, budget and date already filled in.",
        },
      ],
      link: { href: "/gift-shop", label: "gift shop page", after: "has festive ordering examples." },
    },
  },
  {
    slug: "home-decor-store-online-catalogue",
    title: "Home Decor Store Online: Catalogues, Enquiries and Showroom Visits",
    description:
      "Furniture and decor are considered purchases. How a home decor store can use an online catalogue to attract enquiries and bring serious buyers to the showroom.",
    publishedAt: "2026-12-09",
    tags: ["Home decor", "Catalogue"],
    related: ["/home-decor", "/local-shop", "/whatsapp-ordering"],
    body: {
      intro: [
        "Few people buy a sofa or a rug without seeing it, but almost everyone researches online first. A good catalogue gets you onto the shortlist before the customer sets foot outside.",
      ],
      sections: [
        {
          h: "Show the details buyers compare",
          items: [
            "Dimensions, material and colour options",
            "Several photos, including a room setting",
            "Starting price and delivery or assembly information",
            "Availability: in stock, made to order or lead time",
          ],
        },
        {
          h: "Use enquiries, not checkout, for big items",
          p: "For high-value pieces, an enquiry button that sends the product to WhatsApp starts the right conversation: measurements, fabric samples and delivery.",
        },
        {
          h: "Invite them to the showroom",
          p: "Include your address, hours and a map link. Many customers will browse online and then visit to touch the fabric - make that step easy.",
        },
      ],
      link: { href: "/home-decor", label: "home decor page", after: "shows an enquiry-first catalogue." },
    },
  },
  {
    slug: "stationery-shop-school-season-orders",
    title: "Stationery Shop Online: School Season, Bulk Lists and Office Supplies",
    description:
      "Back-to-school lists and office supply reorders drive stationery sales. How a stationery shop can take list-based orders and repeat business online.",
    publishedAt: "2026-12-11",
    tags: ["Stationery", "Online ordering"],
    related: ["/stationery", "/local-shop", "/loyalty-wallet"],
    body: {
      intro: [
        "Stationery sales come in waves: a few busy weeks when school reopens, and steady reorders from offices and tuition centres the rest of the year. Both are easier to serve with an online catalogue.",
      ],
      sections: [
        {
          h: "Make list-based shopping easy",
          p: "Group products into bundles such as 'Class 5 starter kit' or 'Office essentials'. A parent should be able to add a full kit in a few taps.",
        },
        {
          h: "Win repeat business customers",
          items: [
            "Saved details so reorders take seconds",
            "Quantity pricing for schools, offices and tuition centres",
            "Delivery for larger orders, pickup for small ones",
          ],
        },
        {
          h: "Keep stock honest",
          p: "Mark items out of stock as they sell out in peak season, so customers can choose an alternative instead of finding out at the counter.",
        },
      ],
      link: { href: "/stationery", label: "stationery storefront", after: "shows catalogues and bundles." },
    },
  },
  {
    slug: "spa-online-booking-and-packages",
    title: "Spa Online Booking: Treatments, Packages and Gift Vouchers",
    description:
      "A spa sells time and calm. How to present treatments, durations and packages online and let guests book a slot without phone tag.",
    publishedAt: "2026-12-13",
    tags: ["Spas", "Bookings"],
    related: ["/spa", "/salon", "/online-booking"],
    body: {
      intro: [
        "Spa guests want to book when they feel they need it - often late in the evening, on their phone. If the only option is calling during working hours, some of them will simply book somewhere else.",
      ],
      sections: [
        {
          h: "Present treatments clearly",
          items: [
            "Name, duration and price for every treatment",
            "Short descriptions of what each one includes",
            "Packages for couples, brides and monthly wellness",
            "Add-ons such as aromatherapy or a longer session",
          ],
        },
        {
          h: "Let guests choose their time",
          p: "Booking requests with the treatment, preferred time and any special notes arrive on WhatsApp so the front desk can confirm in a message.",
        },
        {
          h: "Sell gifts and memberships",
          p: "Gift vouchers and prepaid packages bring in revenue up front and bring new guests through the door. Wallet credit and memberships make it easy to track what has been used.",
        },
      ],
      link: { href: "/spa", label: "spa page", after: "shows treatment booking from the guest's side." },
    },
  },
  {
    slug: "gym-membership-online-sales",
    title: "Gym Memberships Online: Plans, Trials and Renewals Without the Desk Queue",
    description:
      "Gyms grow on trials and renewals. How to show plans, book trial sessions and make renewing a membership a two-minute job.",
    publishedAt: "2026-12-15",
    tags: ["Gyms", "Memberships"],
    related: ["/gym", "/membership", "/loyalty-wallet"],
    body: {
      intro: [
        "Most gym joiners decide in the evening on their phone and then visit on the weekend. If your plans and prices are not visible when they decide, they will check the next gym.",
      ],
      sections: [
        {
          h: "Show plans like a menu",
          items: [
            "Monthly, quarterly and annual plans side by side",
            "What each plan includes: classes, trainer, locker",
            "A day pass or free trial to lower the first step",
            "Timings and a map link",
          ],
        },
        {
          h: "Book trials online",
          p: "A trial request with name, phone and preferred slot lets staff prepare a proper welcome rather than a hurried walkthrough.",
        },
        {
          h: "Make renewals frictionless",
          p: "Most memberships lapse because renewing is a chore. Reminders before expiry and an easy way to renew keep your members instead of restarting the sale every few months.",
        },
      ],
      link: { href: "/membership", label: "membership feature", after: "handles plans, renewals and expiry." },
    },
  },
  {
    slug: "coworking-space-online-bookings",
    title: "Coworking Space Bookings Online: Day Passes, Desks and Meeting Rooms",
    description:
      "Coworking runs on day passes, monthly desks and hourly rooms. How to list them, take bookings and keep the space full without a sales call each time.",
    publishedAt: "2026-12-17",
    tags: ["Coworking", "Bookings"],
    related: ["/coworking", "/membership", "/online-booking"],
    body: {
      intro: [
        "Coworking customers range from a freelancer who needs a desk for the day to a startup that needs a cabin for a year. One storefront can serve both if it shows the options clearly.",
      ],
      sections: [
        {
          h: "List everything you sell",
          items: [
            "Day passes and hot desks with included amenities",
            "Dedicated desks and private cabins by the month",
            "Meeting rooms by the hour, with capacity and equipment",
            "Event space and virtual office, if you offer them",
          ],
        },
        {
          h: "Take the right details up front",
          p: "For meeting rooms: date, time, duration and number of people. For desks: start date and plan. Requests arrive complete, so confirming is quick.",
        },
        {
          h: "Turn visitors into members",
          p: "Offer a first-day discount or a trial day. Members on monthly plans are far more valuable than one-off visits, so make joining and renewing simple.",
        },
      ],
      link: { href: "/coworking", label: "coworking page", after: "shows bookings and memberships together." },
    },
  },
  {
    slug: "laundry-pickup-delivery-online-orders",
    title: "Laundry Pickup and Delivery: Taking Orders Online Without the Phone Tag",
    description:
      "Laundry is a convenience business. How to list services and rates, schedule pickups and keep customers updated by WhatsApp.",
    publishedAt: "2026-12-19",
    tags: ["Laundry", "Online ordering"],
    related: ["/laundry", "/whatsapp-ordering", "/loyalty-wallet"],
    body: {
      intro: [
        "People choose a laundry for how easy it is: pick-up at the door, on time, back clean. The ordering experience is part of the service, and the best laundries make it a one-minute job.",
      ],
      sections: [
        {
          h: "Publish services and rates",
          items: [
            "Wash and fold, wash and iron, dry clean and steam iron",
            "Per-kg and per-piece pricing",
            "Turnaround time for each service",
            "Areas you serve and any minimum order",
          ],
        },
        {
          h: "Schedule pickups properly",
          p: "Capture the address, a pickup window and a short note - 'ring the bell twice', 'delicate garments'. Confirm with a WhatsApp message so the customer knows someone is coming.",
        },
        {
          h: "Keep customers updated",
          p: "A message at pickup, one when the clothes are ready and one on delivery. Small updates build the trust that makes customers return every week.",
        },
      ],
      link: { href: "/laundry", label: "laundry page", after: "shows pickup scheduling." },
    },
  },
  {
    slug: "guest-house-homestay-direct-bookings",
    title: "Guest House and Homestay Direct Bookings: Rooms, Rates and House Rules",
    description:
      "Guest houses and homestays can win guests without listing fees. How to present rooms, rates and rules and take enquiries directly on WhatsApp.",
    publishedAt: "2026-12-21",
    tags: ["Guest houses", "Bookings"],
    related: ["/guest-house", "/hotel", "/online-booking"],
    body: {
      intro: [
        "Marketplaces bring guests but keep a share of every booking. A direct booking page lets you keep your rate and your relationship with the guest, especially repeat visitors and families.",
      ],
      sections: [
        {
          h: "Show what guests are actually booking",
          items: [
            "Room types with photos, capacity and nightly rate",
            "Facilities: Wi-Fi, parking, breakfast, hot water",
            "House rules and check-in and check-out times",
            "Location, nearby places and how to reach you",
          ],
        },
        {
          h: "Collect booking requests the right way",
          p: "A request with dates, number of guests and a phone number lets you check availability and reply personally on WhatsApp.",
        },
        {
          h: "Build direct repeat business",
          p: "A past guest who has your link can book again without a marketplace. Share it in your confirmation message, on a card at the property and on your social profiles.",
        },
      ],
      link: { href: "/guest-house", label: "guest house page", after: "shows direct booking requests." },
    },
  },
];
