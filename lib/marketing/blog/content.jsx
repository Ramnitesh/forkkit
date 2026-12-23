import Link from "next/link";

import { INDUSTRY_POST_CONTENT } from "./content-industries.jsx";

/*
 * Blog post bodies keyed by slug (see lib/marketing/blog/index.js for metadata).
 * Server components - plain Tailwind, no client JS required.
 */

const P = ({ children }) => (
  <p className="leading-7 text-white/70">{children}</p>
);

const H2 = ({ children }) => (
  <h2 className="pt-6 text-2xl font-black tracking-tight text-white">
    {children}
  </h2>
);

const UL = ({ items }) => (
  <ul className="space-y-2.5 text-white/70">
    {items.map((item) => (
      <li key={item} className="flex gap-3">
        <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
        <span className="leading-7">{item}</span>
      </li>
    ))}
  </ul>
);

const WhatsAppOrderingForBakeries = () => (
  <div className="space-y-4">
    <P>
      Most bakeries on WhatsApp share the same problem: the messages never
      stop. "How much is the 1 kg chocolate cake?" "Do you deliver to
      Koramangala?" "Can I get it by 6 PM?" Every order starts a new
      conversation, and half of them end with the customer asking the same
      four questions again.
    </P>
    <P>
      The fix is not a new app. It is making sure the customer finishes most
      of the order <em>before</em> the message reaches you.
    </P>
    <H2>Put your products online first</H2>
    <P>
      A shareable storefront link does the heavy lifting. A customer opens
      it, sees your cakes with photos, sizes and prices, picks a size, adds
      a message for the cake, chooses delivery or pickup, and picks a time.
      Only then does the order arrive on your WhatsApp - with every detail
      already attached.
    </P>
    <UL
      items={[
        "Sizes and weights with prices, so nobody has to ask",
        "Add-ons: candles, candles topper, eggless, gift wrap",
        "Delivery date and time window chosen by the customer",
        "Occasion and cake message captured with the order",
      ]}
    />
    <H2>Reply to confirm, not to investigate</H2>
    <P>
      When the order arrives structured, your job shrinks to one message:
      "Confirmed, see you at 6." Compare that with the usual back-and-forth
      of ten messages per cake. The customer gets a faster answer, and you
      get your evenings back.
    </P>
    <P>
      If you are just getting started, see how{" "}
      <Link href="/bakery" className="font-semibold text-primary hover:text-primary/80">
        Indocia works for bakeries
      </Link>{" "}
      - the storefront and WhatsApp ordering are free to start.
    </P>
  </div>
);

const RestaurantOnlineOrderingGuide = () => (
  <div className="space-y-4">
    <P>
      Delivery apps brought restaurants a wave of customers - and then kept
      20–30% of every order. For small restaurants with thin margins, that
      math stops working quickly. The alternative is not to abandon online
      ordering; it is to own the channel yourself.
    </P>
    <H2>What a direct ordering setup needs</H2>
    <UL
      items={[
        "A digital menu with photos, prices and variants - always current",
        "An ordering flow that captures pickup, delivery or table requests",
        "One place where orders land - ideally WhatsApp, where you already are",
        "A link you can put in your Instagram bio, Google profile and on tables",
      ]}
    />
    <H2>Digital menu beats PDF menu</H2>
    <P>
      PDF menus are built for printing, not for phones. Customers pinch and
      zoom, lose the prices, and give up. A digital menu opens instantly,
      shows availability, and lets the customer add items to an order in a
      couple of taps.
    </P>
    <H2>Keep the commission-free loop tight</H2>
    <P>
      The goal is a short path: customer sees menu → builds order → order
      reaches your WhatsApp with address, timing and items → you confirm.
      Every extra step loses people. Test the flow yourself on your own
      phone; if it takes more than a minute, cut a step.
    </P>
    <P>
      Our guide on{" "}
      <Link href="/restaurant" className="font-semibold text-primary hover:text-primary/80">
        restaurant websites and WhatsApp ordering
      </Link>{" "}
      walks through the full setup.
    </P>
  </div>
);

const SalonAppointmentBookingTips = () => (
  <div className="space-y-4">
    <P>
      A ringing phone during a haircut is a double loss: the stylist is
      interrupted, and the caller often hangs up. Salons lose more
      appointments to unanswered calls than to competitors.
    </P>
    <H2>Let customers pick the slot themselves</H2>
    <P>
      An online booking link attached to your WhatsApp means the customer
      chooses the service, sees the duration and price, picks an available
      time, and sends the request - without anyone picking up a phone. You
      confirm with one reply.
    </P>
    <H2>Availability that respects your calendar</H2>
    <UL
      items={[
        "Set working hours and closed days once",
        "Show only slots you can actually honour",
        "Capture the service, so you know who to allocate and for how long",
        "Keep confirmations in the same WhatsApp thread as the conversation",
      ]}
    />
    <H2>Reduce no-shows with reminders</H2>
    <P>
      Because the booking lives on WhatsApp, the reminder does too - a
      simple message the evening before cuts no-shows dramatically, with no
      extra software.
    </P>
    <P>
      See the{" "}
      <Link href="/salon" className="font-semibold text-primary hover:text-primary/80">
        salon booking page
      </Link>{" "}
      or the{" "}
      <Link href="/spa" className="font-semibold text-primary hover:text-primary/80">
        spa version
      </Link>{" "}
      for how the flow looks.
    </P>
  </div>
);

const WebsiteForSmallBusinessIndia = () => (
  <div className="space-y-4">
    <P>
      "Should my shop have a website?" In 2026 the better question is: when
      someone searches for your business, what do they find? For small
      businesses in India, a website is not about looking corporate - it is
      about being reachable, verifiable and orderable.
    </P>
    <H2>What your website actually needs</H2>
    <UL
      items={[
        "Loads fast on a mid-range phone on mobile data",
        "Shows what you sell with prices and photos",
        "One clear action: order, book or message you",
        "Your address, hours and a way to contact you",
        "A link that works in an Instagram bio and a Google profile",
      ]}
    />
    <H2>What you can skip - for now</H2>
    <P>
      Blogs you will not update, chatbots nobody uses, five-page about
      sections, and complex contact forms that go to an inbox nobody reads.
      A storefront that turns visitors into WhatsApp conversations beats a
      beautiful site that does nothing.
    </P>
    <H2>Sixty seconds, not six weeks</H2>
    <P>
      A website builder with industry templates means you pick your
      business type, add products or services, and share the link the same
      afternoon. No developer, no hosting bill, no domain negotiation to
      start.
    </P>
    <P>
      Browse the{" "}
      <Link href="/industries" className="font-semibold text-primary hover:text-primary/80">
        industries Indocia supports
      </Link>{" "}
      to see if yours is covered.
    </P>
  </div>
);

const TiffinServiceOnlineOrders = () => (
  <div className="space-y-4">
    <P>
      Tiffin businesses run on repetition: the same customers, weekly menus,
      monthly plans. Yet most still take orders through messages that read
      like puzzles - "next week non-veg only Mon Wed Fri, home address
      changed, start from the 15th."
    </P>
    <H2>Menus and plans belong in one place</H2>
    <P>
      Publish the week's menu once. Customers pick a plan - weekday lunches,
      full week, diet plan - choose their days, add notes like "less oil"
      or "no onion", and submit. The order arrives with their address and
      start date attached.
    </P>
    <H2>What to capture before the order</H2>
    <UL
      items={[
        "Plan type and number of meals per day",
        "Delivery address and landmark",
        "Start date and any pause dates",
        "Dietary notes: Jain, low oil, no spice",
      ]}
    />
    <H2>Confirmations prevent double delivery</H2>
    <P>
      A single confirmation message settles the day's route. New subscriber?
      The same flow captures them without a phone call during your morning
      rush.
    </P>
    <P>
      The{" "}
      <Link href="/tiffin-service" className="font-semibold text-primary hover:text-primary/80">
        tiffin service page
      </Link>{" "}
      shows the full ordering flow.
    </P>
  </div>
);

const HotelDirectBookings = () => (
  <div className="space-y-4">
    <P>
      Online travel agencies fill rooms - at a price. Commission, plus the
      risk that your own guest books the room next door for less. Direct
      bookings are not about abandoning OTAs; they are about giving
      travellers a reason to book with you first.
    </P>
    <H2>Make direct the easiest option</H2>
    <UL
      items={[
        "A room list with photos, rates and facilities on your own link",
        "Check-in and check-out dates collected up front",
        "The link in your Google profile, Instagram bio and WhatsApp status",
        "A fast reply - most direct bookings go to whoever answers first",
      ]}
    />
    <H2>WhatsApp levels the field</H2>
    <P>
      Independent hotels win on personality. When a booking request arrives
      on WhatsApp with dates and room type already filled in, you can reply
      like a host - not a call centre - and confirm availability in minutes.
    </P>
    <H2>Small stays, same playbook</H2>
    <P>
      Guest houses and homestays benefit even more: fewer rooms mean every
      commission saved is a bigger share of revenue. The setup is identical
      - rooms, rates, dates, WhatsApp.
    </P>
    <P>
      See the{" "}
      <Link href="/hotel" className="font-semibold text-primary hover:text-primary/80">
        hotel
      </Link>{" "}
      and{" "}
      <Link href="/guest-house" className="font-semibold text-primary hover:text-primary/80">
        guest house
      </Link>{" "}
      pages.
    </P>
  </div>
);

const DigitalMenuForRestaurants = () => (
  <div className="space-y-4">
    <P>
      A digital menu is the first salesperson a customer meets. Get it wrong
      and they bounce before calling; get it right and the order builds
      itself. Here is what separates menus that convert from menus that
      confuse.
    </P>
    <H2>Structure like a customer thinks</H2>
    <UL
      items={[
        "Start sections with what you are known for, not alphabetically",
        "One clear photo per dish - phones sell food before descriptions do",
        "Prices visible without tapping or zooming",
        "Mark what is unavailable today instead of deleting it",
      ]}
    />
    <H2>Descriptions that answer questions</H2>
    <P>
      "Paneer tikka - 8 pieces, smoky, medium spicy, contains dairy" answers
      in one line what three chat messages would. Spice level, portion size
      and dietary notes reduce the messages that stall orders.
    </P>
    <H2>Make the menu the order flow</H2>
    <P>
      The best menus do not end at reading. Add items, choose pickup or
      delivery, pick a time, send. The restaurant receives a structured
      order, not a screenshot of a menu with circles drawn on it.
    </P>
    <P>
      Build one on the{" "}
      <Link href="/restaurant" className="font-semibold text-primary hover:text-primary/80">
        restaurant platform page
      </Link>
      .
    </P>
  </div>
);

const InstagramBioLinkForShops = () => (
  <div className="space-y-4">
    <P>
      Your Instagram gets the likes; your WhatsApp gets the orders. The link
      in your bio is the bridge between the two - and for most shops, it is
      either missing or pointing at a homepage nobody scrolls.
    </P>
    <H2>The link should open the product, not the homepage</H2>
    <P>
      If someone taps your bio link after seeing a reel of a dress, they
      should land on that dress - with size, price and an enquire button -
      not on a generic page about your brand story.
    </P>
    <H2>Three places your storefront link belongs</H2>
    <UL
      items={[
        "Instagram bio and story highlights",
        "WhatsApp status and business description",
        "Google Business profile website field",
      ]}
    />
    <H2>Capture, do not just chat</H2>
    <P>
      When the enquiry arrives with product, size and colour already filled
      in, replies get shorter and closes get faster. The customer did the
      describing; you just confirm.
    </P>
    <P>
      Works the same way for{" "}
      <Link href="/boutique" className="font-semibold text-primary hover:text-primary/80">
        boutiques
      </Link>{" "}
      and{" "}
      <Link href="/local-shop" className="font-semibold text-primary hover:text-primary/80">
        local shops
      </Link>
      .
    </P>
  </div>
);

const QrCodesForShops = () => (
  <div className="space-y-4">
    <P>
      QR codes are cheap, reusable and still underrated. A sticker on the
      counter, the table, the packaging or the delivery bag can turn a
      one-time buyer into a repeat customer - if it links to the right
      place.
    </P>
    <H2>Where to place them</H2>
    <UL
      items={[
        "Counter and billing desk - for the customer already standing with cash",
        "Table tents - for restaurants and cafés between courses",
        "Packaging and delivery bags - for the reorder a week later",
        "Shop window - for the passer-by after closing hours",
      ]}
    />
    <H2>What the code should open</H2>
    <P>
      Not your Instagram profile - they are already on it sometimes. Your
      storefront: the products, the prices, the order button. Or your Google
      review page, asked at exactly the right moment: after a good
      experience.
    </P>
    <H2>One code, many moments</H2>
    <P>
      Because the storefront link never changes, the same printed code keeps
      working - even when your products and prices do not. Print once,
      place everywhere.
    </P>
    <P>
      Start with your{" "}
      <Link href="/medical-shop" className="font-semibold text-primary hover:text-primary/80">
        medical shop storefront
      </Link>
      .
    </P>
  </div>
);

const LoyaltyProgramsForLocalBusinesses = () => (
  <div className="space-y-4">
    <P>
      Acquiring a new customer costs several times more than keeping an
      existing one - yet most local businesses spend all their energy on
      new faces. A simple loyalty program flips that, without a plastic
      card or a points spreadsheet.
    </P>
    <H2>Three models that work for small businesses</H2>
    <UL
      items={[
        "Wallet: cashback stays with you, guaranteeing the next visit",
        "Points: spend X, earn Y - easy to explain at the counter",
        "Referrals: reward both the existing customer and the new one",
      ]}
    />
    <H2>Keep the rules boring</H2>
    <P>
      If a customer needs a lecture to understand the reward, it will not
      drive behaviour. "Spend ₹2,000, get ₹200 next visit" is understood in
      two seconds - at the counter, on WhatsApp, everywhere.
    </P>
    <H2>WhatsApp makes it personal</H2>
    <P>
      Balance updates, reward reminders and referral links all arrive where
      the customer already reads messages. No app install, no login
      forgotten by next month.
    </P>
    <P>
      Explore{" "}
      <Link href="/loyalty-wallet" className="font-semibold text-primary hover:text-primary/80">
        loyalty wallets
      </Link>
      ,{" "}
      <Link href="/membership" className="font-semibold text-primary hover:text-primary/80">
        memberships
      </Link>{" "}
      and{" "}
      <Link href="/referrals" className="font-semibold text-primary hover:text-primary/80">
        referrals
      </Link>
      .
    </P>
  </div>
);

const CloudKitchenDirectOrders = () => (
  <div className="space-y-4">
    <P>
      Cloud kitchens live on delivery platforms because that is where the
      demand is. But at 25% commission on every order, volume without margin
      is just expensive busyness. The exit is not leaving the apps - it is
      building a second front door you control.
    </P>
    <H2>Own the repeat customer</H2>
    <P>
      The first order can come from an app. The second should come from
      your link - in the customer's WhatsApp, Instagram bio and on the
      flyer in the bag. Repeat orders at full margin are where a cloud
      kitchen becomes profitable.
    </P>
    <H2>What direct ordering requires</H2>
    <UL
      items={[
        "A menu link that opens instantly on any phone",
        "Delivery and pickup details captured with the order",
        "A single inbox - WhatsApp - where every order lands",
        "A reason to keep the link: offers, loyalty, consistency",
      ]}
    />
    <H2>Keep both channels healthy</H2>
    <P>
      Use platforms for discovery, your own link for retention. Over a few
      months, the ratio shifts - and so does your margin.
    </P>
    <P>
      See the{" "}
      <Link href="/cloud-kitchen" className="font-semibold text-primary hover:text-primary/80">
        cloud kitchen setup
      </Link>{" "}
      in detail.
    </P>
  </div>
);

const PetGroomingBookingSystem = () => (
  <div className="space-y-4">
    <P>
      Pet grooming appointments fail differently than haircuts. A wrong
      breed assumption, a matted coat, an anxious dog with no time slot
      buffer - and the whole day slips. Most of it is preventable at the
      booking stage.
    </P>
    <H2>Capture before the appointment</H2>
    <UL
      items={[
        "Pet name, breed and approximate size",
        "Service: bath, full groom, de-shedding, nails",
        "Coat condition and any known handling concerns",
        "Preferred date and time - with duration visible up front",
      ]}
    />
    <H2>Duration is part of the product</H2>
    <P>
      Showing "Full grooming · 90 minutes" sets expectations for both
      sides. Owners plan their drop-off; you plan your chair. Bookings that
      arrive without duration turn into overruns.
    </P>
    <H2>Confirmations build trust</H2>
    <P>
      A WhatsApp confirmation with service, time and price - sent
      immediately - reassures an owner handing over a family member. That
      trust is the whole business.
    </P>
    <P>
      The{" "}
      <Link href="/pet-grooming" className="font-semibold text-primary hover:text-primary/80">
        pet grooming booking page
      </Link>{" "}
      shows the flow end to end.
    </P>
  </div>
);

const MedicalShopOnlineOrdering = () => (
  <div className="space-y-4">
    <P>
      Walk past any neighbourhood chemist and you will see the same thing:
      a phone buzzing with WhatsApp photos of prescriptions, voice notes
      reading out medicine names, and a counter assistant typing "which
      strength?" for the fifth time that hour. Customers already prefer
      WhatsApp. What is missing is structure.
    </P>
    <H2>Give customers one link instead of a message maze</H2>
    <P>
      A storefront link lets a customer search your health and wellness
      products, add them to a cart, enter their address and send the order
      to your WhatsApp in one clean message. For items that need a
      prescription, the customer can attach it to the order and your
      pharmacist checks it before confirming.
    </P>
    <UL
      items={[
        "Everyday items first: vitamins, first aid, baby care, personal care and devices",
        "Clear pack sizes and prices so nobody has to ask",
        "A note on every prescription-only product that a valid prescription is required",
        "Name, phone and delivery address captured with every order",
      ]}
    />
    <H2>Stay inside the rules</H2>
    <P>
      Pharmacies work under licensing and prescription rules that differ by
      state and country. An online ordering link does not change them: the
      pharmacist still verifies prescriptions and decides what can be sold
      and delivered. Check your local requirements, and use the link to
      collect orders - not to bypass your own checks.
    </P>
    <H2>Confirm like a pharmacist, not a call centre</H2>
    <P>
      When an order arrives complete, your reply is short: availability,
      total, delivery time. Substitutions and questions stay human - a
      pharmacist suggesting an alternative is a service customers value.
    </P>
    <P>
      Start with the{" "}
      <Link href="/medical-shop" className="font-semibold text-primary hover:text-primary/80">
        medical shop storefront
      </Link>{" "}
      and add your products in an afternoon.
    </P>
  </div>
);

const MedicalShopHomeDelivery = () => (
  <div className="space-y-4">
    <P>
      For a medical shop, delivery is not a luxury. Elderly customers,
      people with long-term conditions and new parents often cannot step
      out, and they will stay loyal to the shop that makes it easy. You do
      not need a delivery app to do this well.
    </P>
    <H2>Decide your delivery promise</H2>
    <UL
      items={[
        "The areas or distance you cover, stated on your storefront",
        "Delivery timings: for example same day for orders before 4 PM",
        "A minimum order value or a small delivery fee",
        "Who delivers - a staff member you trust, or a local rider",
      ]}
    />
    <H2>Collect everything on the first order</H2>
    <P>
      Address, landmark, phone number and preferred time should be part of
      the order itself. The second order from the same customer should not
      ask for any of it again - saved customer details turn a repeat
      delivery into a two-tap job.
    </P>
    <H2>Keep the human touch</H2>
    <P>
      A WhatsApp message when the order leaves the shop - "your order is on
      the way, arriving in about 30 minutes" - does more for trust than any
      app notification. Customers are often anxious when waiting for
      medicines; clear updates calm that.
    </P>
    <H2>Handle sensitive items with care</H2>
    <P>
      Deliver in plain, sealed packaging, confirm the recipient on handover
      and follow the rules for prescription items in your area. Customers
      notice discretion.
    </P>
    <P>
      The{" "}
      <Link href="/whatsapp-ordering" className="font-semibold text-primary hover:text-primary/80">
        WhatsApp ordering flow
      </Link>{" "}
      shows how an order reaches your phone ready to dispatch.
    </P>
  </div>
);

const MedicalShopRefillRemindersLoyalty = () => (
  <div className="space-y-4">
    <P>
      A medical shop's best customer is the one who needs the same items
      every month. Blood pressure strips, supplements, baby formula - a
      regular customer is worth far more than a one-time visitor, and they
      are easy to lose to a shop that simply remembers them.
    </P>
    <H2>Remember what regulars buy</H2>
    <P>
      When every order is stored against the customer, you can see what
      they bought last time in seconds. Re-ordering becomes "same as last
      month?" instead of starting from scratch.
    </P>
    <H2>Send refill nudges</H2>
    <P>
      If a customer bought a 30-day pack, a friendly WhatsApp message on
      day 26 - "your monthly order is due, shall we send the same?" -
      brings the order back before they think of shopping elsewhere. Keep
      it a helpful reminder, never a push to buy more than they need.
    </P>
    <H2>Reward loyalty without discounting medicines</H2>
    <UL
      items={[
        "Wallet credit or points on health and personal-care items, where margins allow",
        "Referral rewards when a regular brings a neighbour",
        "Free delivery for regular customers above a set order value",
        "Birthday or festival greetings that cost nothing but build warmth",
      ]}
    />
    <P>
      Set up a{" "}
      <Link href="/loyalty-wallet" className="font-semibold text-primary hover:text-primary/80">
        loyalty wallet
      </Link>{" "}
      and let your regulars see their balance on your storefront.
    </P>
  </div>
);

export const POST_CONTENT = {
  ...INDUSTRY_POST_CONTENT,
  "whatsapp-ordering-for-bakeries": WhatsAppOrderingForBakeries,
  "restaurant-online-ordering-guide": RestaurantOnlineOrderingGuide,
  "salon-appointment-booking-tips": SalonAppointmentBookingTips,
  "website-for-small-business-india": WebsiteForSmallBusinessIndia,
  "tiffin-service-online-orders": TiffinServiceOnlineOrders,
  "hotel-direct-bookings": HotelDirectBookings,
  "digital-menu-for-restaurants": DigitalMenuForRestaurants,
  "instagram-bio-link-for-shops": InstagramBioLinkForShops,
  "qr-codes-for-shops": QrCodesForShops,
  "loyalty-programs-for-local-businesses": LoyaltyProgramsForLocalBusinesses,
  "cloud-kitchen-direct-orders": CloudKitchenDirectOrders,
  "pet-grooming-booking-system": PetGroomingBookingSystem,
  "medical-shop-online-ordering": MedicalShopOnlineOrdering,
  "medical-shop-home-delivery": MedicalShopHomeDelivery,
  "medical-shop-refill-reminders-loyalty": MedicalShopRefillRemindersLoyalty,
};
