"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Instagram,
  MapPin,
  Phone,
  ShoppingBag,
  Star,
  Facebook,
  ChevronRight,
  Heart,
  Truck,
  MessageCircleMore,
} from "lucide-react";
import { getGoogleMapsUrl, getTenantUrl } from "@/lib/navigation";
import {
  normalizePhone,
  whatsappNumber as waNumber,
} from "@/lib/phone";
import IndociaFooter from "@/components/slug/indocia-footer";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { supportsBookings } from "@/lib/business-capabilities";
import {
  getDayShifts,
  getDayHoursDetail,
  formatTimeShort,
} from "@/lib/business-hours";

const toMinutes = (time) => {
  const [hours, minutes] = String(time || "")
    .split(":")
    .map(Number);

  return (hours || 0) * 60 + (minutes || 0);
};
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { ProductLabelMarker } from "@/components/slug/common/product-label";

export default function BusinessTemplate({
  data,
  slug,
  businessType = "restaurant",
}) {
  const t = data?.tenant || {};

  const hasSocialLinks = Object.values(t.socialLinks || {}).some(Boolean);

  /* Featured cards open the product sheet instead of navigating. */
  const { openProduct } = useStorefrontSession();
  const products = data?.products || [];
  const categories = data?.categories || [];

  /*
   * ---------------------------------------------------------
   * BUSINESS TYPE CONFIG
   * ---------------------------------------------------------
   */

  const configs = {
    restaurant: {
      eyebrow: "Welcome to",
      primaryAction: "Order Menu",
      primaryIcon: ShoppingBag,
      primaryPath: "/order",
      secondaryAction: "Book a Table",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Our Favourites",
      showcaseSubtitle: "A few things our guests love",
      categoryTitle: "Explore Our Menu",
      categorySubtitle: "Discover something delicious",
      bookingLabel: "Reserve your table",
      bookingText:
        "Planning a special meal? Reserve your table and enjoy your time with us.",
      qualityText: "Thoughtfully prepared dishes and memorable experiences.",
    },

    bakery: {
      eyebrow: "Fresh from",
      primaryAction: "Order Now",
      primaryIcon: ShoppingBag,
      primaryPath: "/order",
      secondaryAction: "Reserve Your Spot",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Fresh Favourites",
      showcaseSubtitle: "Made fresh for you",
      categoryTitle: "Explore Our Menu",
      categorySubtitle: "Find your favourite treats",
      bookingLabel: "Reserve your spot",
      bookingText:
        "Place your order ahead of time and collect it when convenient.",
      qualityText: "Freshly baked with quality ingredients and care.",
    },

    cafe: {
      eyebrow: "Welcome to",
      primaryAction: "Order Menu",
      primaryIcon: ShoppingBag,
      primaryPath: "/order",
      secondaryAction: "Reserve Your Spot",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Our Favourites",
      showcaseSubtitle: "A few things our guests love",
      categoryTitle: "Explore Our Menu",
      categorySubtitle: "Discover something delicious",
      bookingLabel: "Reserve your spot",
      bookingText: "Plan your visit and reserve your spot in advance.",
      qualityText: "Thoughtfully prepared dishes and memorable experiences.",
    },

    salon: {
      eyebrow: "Welcome to",
      primaryAction: "Our Services",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Appointment",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Services",
      showcaseSubtitle: "Look good. Feel even better.",
      categoryTitle: "Our Services",
      categorySubtitle: "Explore everything we offer",
      bookingLabel: "Book your appointment",
      bookingText:
        "Choose a convenient time and let our team take care of you.",
      qualityText: "Professional beauty services to help you feel confident.",
    },

    pet_grooming: {
      eyebrow: "Welcome to",
      primaryAction: "Our Services",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Appointment",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Services",
      showcaseSubtitle: "Pamper your furry friends",
      categoryTitle: "Our Services",
      categorySubtitle: "Explore everything we offer",
      bookingLabel: "Book grooming appointment",
      bookingText:
        "Choose a convenient time and let our groomers take care of your pet.",
      qualityText: "Professional pet grooming for happy, healthy pets.",
    },

    gym: {
      eyebrow: "Welcome to",
      primaryAction: "Our Services",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Session",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Services",
      showcaseSubtitle: "Train. Transform. Thrive.",
      categoryTitle: "Our Services",
      categorySubtitle: "Explore memberships & classes",
      bookingLabel: "Book your session",
      bookingText: "Start your fitness journey with us today.",
      qualityText:
        "Professional fitness services to help you reach your goals.",
    },

    laundry: {
      eyebrow: "Welcome to",
      primaryAction: "Our Services",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Schedule Pickup",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Services",
      showcaseSubtitle: "Fresh. Clean. Delivered.",
      categoryTitle: "Our Services",
      categorySubtitle: "Explore our laundry services",
      bookingLabel: "Schedule pickup",
      bookingText: "Book a convenient pickup and delivery time.",
      qualityText: "Professional cleaning services for your garments and home.",
    },

    local_services: {
      eyebrow: "Welcome to",
      primaryAction: "Our Services",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Service",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Services",
      showcaseSubtitle: "Reliable services at your doorstep",
      categoryTitle: "Our Services",
      categorySubtitle: "Explore everything we offer",
      bookingLabel: "Book a service",
      bookingText: "Schedule a service at your convenience.",
      qualityText: "Trusted local services delivered with care.",
    },

    coworking: {
      eyebrow: "Welcome to",
      primaryAction: "Our Spaces",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Space",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Spaces",
      showcaseSubtitle: "Work your way",
      categoryTitle: "Our Spaces",
      categorySubtitle: "Explore desks, rooms & passes",
      bookingLabel: "Book your space",
      bookingText: "Reserve a desk or meeting room for your needs.",
      qualityText: "Flexible workspaces designed for productivity.",
    },

    hotel: {
      eyebrow: "Welcome to",
      primaryAction: "View Rooms",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Room",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Rooms",
      showcaseSubtitle: "Comfort meets hospitality",
      categoryTitle: "Our Rooms",
      categorySubtitle: "Explore our accommodations",
      bookingLabel: "Book your stay",
      bookingText: "Reserve your room for a comfortable stay.",
      qualityText: "Comfortable stays with warm hospitality.",
    },

    guest_house: {
      eyebrow: "Welcome to",
      primaryAction: "View Rooms",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Room",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Rooms",
      showcaseSubtitle: "Your home away from home",
      categoryTitle: "Our Rooms",
      categorySubtitle: "Explore our accommodations",
      bookingLabel: "Book your stay",
      bookingText: "Reserve your room for a cozy stay.",
      qualityText: "Cozy accommodations with personalized hospitality.",
    },

    spa: {
      eyebrow: "Welcome to",
      primaryAction: "Our Services",
      primaryIcon: ArrowRight,
      primaryPath: "/services",
      secondaryAction: "Book Appointment",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Signature Experiences",
      showcaseSubtitle: "Relax, refresh and recharge",
      categoryTitle: "Explore Our Services",
      categorySubtitle: "Discover our treatments",
      bookingLabel: "Book your experience",
      bookingText: "Reserve your preferred time for a relaxing experience.",
      qualityText: "Relaxing treatments designed to help you recharge.",
    },

    tiffin: {
      eyebrow: "Welcome to",
      primaryAction: "View Menu",
      primaryIcon: ShoppingBag,
      primaryPath: "/order",
      secondaryAction: "Subscribe",
      secondaryIcon: CalendarDays,
      secondaryPath: "/booking",
      showcaseTitle: "Popular Meals",
      showcaseSubtitle: "Homely food, made fresh",
      categoryTitle: "Explore Our Menu",
      categorySubtitle: "Something for every day",
      bookingLabel: "Plan your meals",
      bookingText: "Get your meals planned and delivered with ease.",
      qualityText: "Fresh, wholesome meals with the comfort of home.",
    },
  };

  const config = configs[businessType] || configs.restaurant;

  /*
   * Only templates with a booking flow (restaurant, cafe, salon, spa) expose
   * the Reserve/Book actions and booking CTA. Order-only types (bakery,
   * tiffin, cloud_kitchen, fresh_market) show order actions only.
   */
  const canBook = supportsBookings(businessType);

  const PrimaryIcon = config.primaryIcon;
  const SecondaryIcon = config.secondaryIcon;

  /*
   * ---------------------------------------------------------
   * IMAGE COLLECTION
   *
   * We use the existing banner + product images.
   * No new database field is required.
   * ---------------------------------------------------------
   */

  const productImages = products
    .flatMap((p) => (Array.isArray(p.images) ? p.images : []))
    .filter(Boolean);

  const images = [
    ...(t.banner ? [t.banner] : []),
    ...(t.logo ? [t.logo] : []),
    ...productImages,
  ].filter(Boolean);

  /*
   * Remove duplicate images
   */

  const uniqueImages = [...new Set(images)];

  /*
   * Featured products
   *
   * Only showcase a small number on the home page.
   * Full menu remains on /order.
   */

  const featuredProducts = products
    .filter((p) => p.available !== false && p.images?.length)
    .slice(0, 8);

  /*
   * ---------------------------------------------------------
   * HELPERS
   * ---------------------------------------------------------
   */

  const tenantUrl = (path) => getTenantUrl(slug, path);

  /*
   * ---------------------------------------------------------
   * BUSINESS HOURS STATUS
   * ---------------------------------------------------------
   */

  const getBusinessStatus = () => {
    const now = new Date();

    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    /*
     * Resolve today's typed segments (shift / break / second shift) from
     * per-day business hours, falling back to the legacy flat shape.
     */
    const detail = getDayHoursDetail(t.businessHours, now);

    if (detail.closed || !detail.segments.length) {
      return {
        state: "closed",
        label: "Closed today",
      };
    }

    const segments = detail.segments;

    /*
     * Inside a break? Show when service resumes.
     */
    const activeBreak = segments.find(
      (segment) =>
        segment.type === "break" &&
        currentMinutes >= toMinutes(segment.open) &&
        currentMinutes < toMinutes(segment.close),
    );

    if (activeBreak) {
      return {
        state: "break",
        label: `Break time · Reopens at ${formatTimeShort(activeBreak.close)}`,
      };
    }

    /*
     * Inside any open shift (including the second shift)?
     */
    const activeShift = segments.find(
      (segment) =>
        segment.type !== "break" &&
        currentMinutes >= toMinutes(segment.open) &&
        currentMinutes < toMinutes(segment.close),
    );

    if (activeShift) {
      return {
        state: "open",
        label: `Open now · Closes at ${formatTimeShort(activeShift.close)}`,
      };
    }

    /*
     * Before the first shift opens today.
     */
    const firstSegment = segments[0];

    if (currentMinutes < toMinutes(firstSegment.open)) {
      return {
        state: "closed",
        label: `Closed now · Opens at ${formatTimeShort(firstSegment.open)}`,
      };
    }

    /*
     * After everything closed - opens tomorrow with the first shift.
     */
    return {
      state: "closed",
      label: `Closed now · Opens tomorrow at ${formatTimeShort(firstSegment.open)}`,
    };
  };

  const businessStatus = getBusinessStatus();

  return (
    <main
      className="min-h-screen overflow-hidden text-neutral-900"
      style={{
        backgroundColor: `${t.accentColor || "#fafafa"}`,
      }}
    >
      {/* =====================================================
          HERO
      ===================================================== */}
      <section className="relative min-h-[680px] overflow-hidden md:min-h-[760px]">
        {/* BACKGROUND IMAGE */}

        {t.banner ? (
          <img
            src={t.banner}
            alt={t.name || "Business"}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: "linear-gradient(135deg, #111827, #374151, #111827)",
            }}
          />
        )}

        {/* DARK OVERLAY */}

        <div className="absolute inset-0 bg-black/55" />

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

        {/* HERO CONTENT */}

        <div className="relative z-10 mx-auto flex min-h-[620px] max-w-7xl items-end px-4 md:min-h-[680px] md:px-8">
          <div className="max-w-3xl text-white">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-white/75 md:text-base">
                {config.eyebrow}
              </p>

              <h1 className="text-5xl font-black leading-[0.95] tracking-tight md:text-7xl">
                {t.name}
              </h1>

              {t.tagline && (
                <p className="mt-5 max-w-2xl text-lg leading-7 text-white/85 md:text-2xl md:leading-9">
                  {t.tagline}
                </p>
              )}

              {/* INFO */}

              <div className="mt-6 flex flex-wrap gap-2">
                {/* Clickable open/closed status -> weekly hours popup */}
                <WeeklyHoursPopup businessHours={t.businessHours}>
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-input bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground backdrop-blur transition-opacity hover:bg-secondary/80 hover:opacity-85"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${businessStatus.state === "open" ? "bg-green-400" : businessStatus.state === "break" ? "bg-amber-400" : "bg-white/60"}`}
                    />
                    {businessStatus.label}

                    <ChevronRight className="h-3.5 w-3.5 -rotate-90" />
                  </button>
                </WeeklyHoursPopup>

                {t.address && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      t.name && t.address ? `${t.name}, ${t.address}` : "",
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block cursor-pointer"
                  >
                    <span className="inline-flex max-w-full items-start gap-1 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold backdrop-blur">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 whitespace-normal break-words">
                        {t.address}
                      </span>
                    </span>
                  </a>
                )}
              </div>

              {/* ACTIONS */}

              <div
                className={`mt-8 grid max-w-xl gap-3 ${canBook ? "grid-cols-2" : "grid-cols-1"}`}
              >
                <Link href={tenantUrl(config.primaryPath)}>
                  <motion.div
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex min-h-[62px] items-center justify-between rounded-2xl px-5 py-4 font-bold text-white shadow-xl"
                    style={{
                      backgroundColor: t.primaryColor || "#111827",
                      color: getReadableColor(t.primaryColor || "#111827"),
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <PrimaryIcon className="h-5 w-5" />
                      {config.primaryAction}
                    </span>

                    <ChevronRight className="h-5 w-5" />
                  </motion.div>
                </Link>

                {canBook && (
                  <Link href={tenantUrl(config.secondaryPath)}>
                    <motion.div
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.98 }}
                      className="flex min-h-[62px] items-center justify-between rounded-2xl border border-white/30 bg-white/10 px-5 py-4 font-bold text-white shadow-xl backdrop-blur-md"
                    >
                      <span className="flex items-center gap-2">
                        <SecondaryIcon className="h-5 w-5" />
                        {config.secondaryAction}
                      </span>

                      <ChevronRight className="h-5 w-5" />
                    </motion.div>
                  </Link>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </section>
      {/* =====================================================
          QUICK INTRO
      ===================================================== */}
      <section className="relative z-10 -mt-8 px-4">
        <div className="mx-auto grid max-w-6xl gap-3 rounded-3xl bg-white p-4 shadow-2xl md:grid-cols-3 md:p-5">
          {/* QUALITY */}
          <div className="flex items-center gap-4 rounded-2xl bg-neutral-50 p-4">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              <Star className="h-5 w-5 fill-current" />
            </div>

            <div className="min-w-0">
              <h3 className="font-bold">
                {businessType === "salon" || businessType === "spa"
                  ? "Professional Care"
                  : "Quality First"}
              </h3>

              <p className="mt-0.5 text-sm leading-5 text-neutral-500">
                {config.qualityText}
              </p>
            </div>
          </div>

          {/* EASY ORDERING / BOOKING */}
          <div className="flex items-center gap-4 rounded-2xl bg-neutral-50 p-4">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              {businessType === "salon" || businessType === "spa" ? (
                <CalendarDays className="h-5 w-5" />
              ) : (
                <ShoppingBag className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="font-bold">
                {businessType === "salon" || businessType === "spa"
                  ? "Easy Booking"
                  : "Easy Ordering"}
              </h3>

              <p className="mt-0.5 text-sm leading-5 text-neutral-500">
                {businessType === "salon" || businessType === "spa"
                  ? "Book your appointment in just a few clicks."
                  : "Order your favourites quickly and easily."}
              </p>
            </div>
          </div>

          {/* SERVICE / DELIVERY */}
          <div className="flex items-center gap-4 rounded-2xl bg-neutral-50 p-4">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              {businessType === "salon" || businessType === "spa" ? (
                <Heart className="h-5 w-5" />
              ) : (
                <Truck className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="font-bold">
                {businessType === "salon" || businessType === "spa"
                  ? "Personalized Service"
                  : "Delivery Partner"}
              </h3>

              <p className="mt-0.5 text-sm leading-5 text-neutral-500">
                {businessType === "salon" || businessType === "spa"
                  ? "Care and service tailored to your needs."
                  : "Convenient delivery to your doorstep."}
              </p>
            </div>
          </div>
        </div>
      </section>
      {/* =====================================================
          FEATURED PRODUCTS
      ===================================================== */}
      {featuredProducts.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <p
                className="text-sm font-bold uppercase tracking-[0.18em]"
                style={{
                  color: t.primaryColor || "#111827",
                }}
              >
                {config.showcaseSubtitle}
              </p>

              <h2
                className="mt-2 text-3xl font-black tracking-tight md:text-5xl"
                style={{ color: getReadableColor(t.accentColor) }}
              >
                {config.showcaseTitle}
              </h2>
            </div>

            <Link
              href={tenantUrl(config.primaryPath)}
              className="hidden items-center gap-1 text-sm font-bold md:flex"
              style={{
                color: t.primaryColor || "#111827",
              }}
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
            {featuredProducts.map((product, index) => (
              <motion.div
                key={product.id}
                initial={{
                  opacity: 0,
                  y: 20,
                }}
                whileInView={{
                  opacity: 1,
                  y: 0,
                }}
                viewport={{
                  once: true,
                  amount: 0.2,
                }}
                transition={{
                  delay: index * 0.05,
                }}
              >
                <Link
                  href={tenantUrl(`/product/${product.id}`)}
                  onClick={(event) => {
                    event.preventDefault();

                    openProduct({ productId: product.id });
                  }}
                  className="group block w-full text-left"
                >
                  <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-neutral-100">
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
                    />

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-4 pt-16">
                      <ProductLabelMarker
                        t={t}
                        value={product.diet}
                        className="mb-1.5"
                      />

                      <h3 className="line-clamp-2 font-bold text-white md:text-lg">
                        {product.name}
                      </h3>

                      {product.price && (
                        <p className="mt-1 text-sm font-semibold text-white/80">
                          ₹
                          {Number(
                            product.discountPrice || product.price,
                          ).toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>

          <div className="mt-6 md:hidden">
            <Link href={tenantUrl(config.primaryPath)}>
              <div
                className="flex items-center justify-center gap-2 rounded-2xl py-4 font-bold text-white"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                  color: getReadableColor(t.primaryColor || "#111827"),
                }}
              >
                {config.primaryAction}
                <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          </div>
        </section>
      )}
      {/* =====================================================
          CATEGORY SHOWCASE
      ===================================================== */}
      {categories.length > 0 && (
        <section className="bg-white py-20 md:py-28">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="mb-10 text-center">
              <p
                className="text-sm font-bold uppercase tracking-[0.18em]"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                {config.categorySubtitle}
              </p>

              <h2 className="mt-2 text-3xl font-black md:text-5xl">
                {config.categoryTitle}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {categories.slice(0, 8).map((category, index) => {
                const categoryProducts = products.filter(
                  (p) => p.categoryId === category.id,
                );

                const categoryImage = categoryProducts.find(
                  (p) => p.images?.[0],
                )?.images?.[0];

                return (
                  <Link
                    key={category.id}
                    href={tenantUrl(
                      businessType === "salon" || businessType === "spa"
                        ? "/services"
                        : "/order",
                    )}
                  >
                    <motion.div
                      whileHover={{ y: -5 }}
                      className="group relative aspect-[4/3] overflow-hidden rounded-3xl bg-neutral-100"
                    >
                      {categoryImage ? (
                        <img
                          src={categoryImage}
                          alt={category.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-5xl">
                          {category.icon || "✨"}
                        </div>
                      )}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />

                      <div className="absolute bottom-0 left-0 right-0 p-4 text-white">
                        <div className="text-2xl">{category.icon || "✨"}</div>

                        <h3 className="mt-1 font-bold md:text-lg">
                          {category.name}
                        </h3>

                        <p className="text-xs text-white/70">
                          {categoryProducts.length}{" "}
                          {businessType === "salon" || businessType === "spa"
                            ? "services"
                            : "items"}
                        </p>
                      </div>
                    </motion.div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
      {/* =====================================================
          IMAGE GALLERY
      ===================================================== */}
      {uniqueImages.length > 1 && (
        <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
          <div className="mb-10">
            <p
              className="text-sm font-bold uppercase tracking-[0.18em]"
              style={{
                color: t.primaryColor || "#111827",
              }}
            >
              Take a look
            </p>

            <h2
              className="mt-2 text-3xl font-black md:text-5xl"
              style={{ color: getReadableColor(t.accentColor) }}
            >
              Experience {t.name}
            </h2>
          </div>

          <div className="grid auto-rows-[180px] grid-cols-2 gap-3 md:auto-rows-[240px] md:grid-cols-4 md:gap-5">
            {uniqueImages.slice(0, 10).map((image, index) => {
              const featured = index === 0 || index === 5;

              return (
                <motion.div
                  key={`${image}-${index}`}
                  initial={{
                    opacity: 0,
                    scale: 0.96,
                  }}
                  whileInView={{
                    opacity: 1,
                    scale: 1,
                  }}
                  viewport={{
                    once: true,
                  }}
                  className={`overflow-hidden rounded-3xl bg-neutral-100 ${ featured ? "col-span-2 row-span-2" : "col-span-1 row-span-1" }`}
                >
                  <img
                    src={image}
                    alt={`${t.name || "Business"} gallery ${index + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 hover:scale-105"
                  />
                </motion.div>
              );
            })}
          </div>
        </section>
      )}
      {/* =====================================================
          BOOKING CTA (restaurant / cafe / salon / spa only)
      ===================================================== */}
      {canBook && (
        <section
          className="relative overflow-hidden py-20 text-white md:py-28"
          style={{
            backgroundColor: t.primaryColor || "#111827",
          }}
        >
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />

          <div className="absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-black/20 blur-3xl" />

          <div className="relative mx-auto flex max-w-6xl flex-col items-center justify-between gap-8 px-4 text-center md:flex-row md:px-8 md:text-left">
            <div className="max-w-2xl">
              <p
                className="text-sm font-bold uppercase tracking-[0.18em] text-white/60"
                style={{ color: getReadableColor(t.primaryColor || "#111827") }}
              >
                {config.bookingLabel}
              </p>

              <h2
                className="mt-3 text-3xl font-black md:text-5xl"
                style={{ color: getReadableColor(t.primaryColor || "#111827") }}
              >
                Make your next visit special.
              </h2>

              <p
                className="mt-4 max-w-xl text-white/75 md:text-lg"
                style={{ color: getReadableColor(t.primaryColor || "#111827") }}
              >
                {config.bookingText}
              </p>
            </div>

            <Link href={tenantUrl(config.secondaryPath)}>
              <motion.div
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                className="flex min-w-[220px] items-center justify-center gap-2 rounded-2xl bg-white px-7 py-4 font-bold shadow-2xl"
                style={{
                  background: t.accentColor,
                  color: t.primaryColor || "#111827",
                }}
              >
                <CalendarDays className="h-5 w-5" />
                {config.secondaryAction}
              </motion.div>
            </Link>
          </div>
        </section>
      )}
      {/* =====================================================
          CONTACT / LOCATION
      ===================================================== */}
      <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
        <div className="grid gap-6 md:grid-cols-2">
          {/* LOCATION */}

          <div className="rounded-3xl bg-white p-7 shadow-sm md:p-10">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                t.name && t.address ? `${t.name}, ${t.address}` : "",
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block cursor-pointer"
            >
              <div
                className="grid h-12 w-12 place-items-center rounded-2xl text-white"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                  color: getReadableColor(t.primaryColor || "#111827"),
                }}
              >
                <MapPin className="h-5 w-5" />
              </div>

              <h3 className="mt-6 text-2xl font-black">Get Direction</h3>

              <p className="mt-3 leading-7 text-neutral-500 hover:text-neutral-700">
                {t.address || "Contact us for our location."}
              </p>
            </a>
            {t.phone && (
              <Link
                href={`tel:${normalizePhone(t.phone)}`}
                className="mt-5 inline-flex items-center gap-2 font-semibold"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                <Phone className="h-4 w-4" />
                {normalizePhone(t.phone)}
              </Link>
            )}
          </div>

          {/* GOOGLE RATING */}

          <div className="rounded-3xl bg-white p-7 shadow-sm md:p-10">
            <div
              className="grid h-12 w-12 place-items-center rounded-2xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              <Star className="h-5 w-5 fill-current" />
            </div>

            <h3 className="mt-6 text-2xl font-black">Google rating</h3>

            <div className="mt-5 rounded-2xl bg-neutral-50 p-5">
              <p className="text-sm text-neutral-500">
                See what our customers say on Google.
              </p>
            </div>

            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                t.name && t.address ? `${t.name}, ${t.address}` : "",
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex font-semibold"
              style={{
                color: getReadableTextColor(t.primaryColor, "#ffffff"),
              }}
            >
              Rate us on Google
            </a>
          </div>
        </div>
      </section>
      {/* =====================================================
          FOOTER
      ===================================================== */}
      <footer className="border-t bg-white text-neutral-900">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-3 md:px-8">
          <div>
            <div className="flex items-center gap-3">
              {t.logo ? (
                <img
                  src={t.logo}
                  alt={t.name}
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <div
                  className="grid h-12 w-12 place-items-center rounded-full text-lg font-black text-white md:h-14 md:w-14"
                  style={{
                    backgroundColor: t.primaryColor || "#111827",
                    color: getReadableColor(t.primaryColor || "#111827"),
                  }}
                >
                  {(t.name || "B").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-lg font-black md:text-xl">
                  {t.name}
                </div>

                {t.tagline && (
                  <p className="max-w-sm text-sm leading-6 text-neutral-500">
                    {t.tagline}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-bold">Contact</h3>

            <div className="mt-4 space-y-3 text-sm text-neutral-500">
              {t.address && (
                <a
                  href={getGoogleMapsUrl(t.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex gap-2 hover:underline"
                >
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span>{t.address}</span>
                </a>
              )}

              {t.whatsappNumber && (
                <Link
                  href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                  className="flex items-center gap-2"
                >
                  <MessageCircleMore className="h-4 w-4" />
                  {normalizePhone(t.whatsappNumber)}
                </Link>
              )}
              {t.phone && (
                <Link
                  href={`tel:${normalizePhone(t.phone)}`}
                  className="flex items-center gap-2"
                >
                  <Phone className="h-4 w-4" />
                  {normalizePhone(t.phone)}
                </Link>
              )}
              {t.email && (
                <a
                  href={`mailto:${t.email}`}
                  className="flex items-center gap-2"
                >
                  <span>📧</span>
                  {t.email}
                </a>
              )}
            </div>
          </div>

          {hasSocialLinks && (
            <div>
              <h3 className="font-bold">Follow us</h3>

              <div className="mt-4 flex gap-3">
                {t.socialLinks?.instagram && (
                  <a
                    href={t.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="grid h-10 w-10 place-items-center rounded-full transition hover:scale-105 bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Instagram className="h-4 w-4" />
                  </a>
                )}

                {t.socialLinks?.facebook && (
                  <a
                    href={t.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="grid h-10 w-10 place-items-center rounded-full transition hover:scale-105 bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Facebook className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
        <IndociaFooter primaryColor={getReadableTextColor(t.primaryColor)} />
      </footer>
    </main>
  );
}
