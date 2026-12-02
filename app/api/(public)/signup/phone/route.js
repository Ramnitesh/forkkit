import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { buildStarter } from "@/lib/templates";
import { createStarterCatalog } from "@/lib/catalog";
import { seedDefaultAccommodationResources } from "@/lib/accommodation-resources";
import { signToken, verifyToken } from "@/lib/auth";
import {
  CUSTOM_INDUSTRY_SLUG,
  getIndustryTemplate,
  isKnownIndustry,
  sanitizeIndustrySetup,
} from "@/lib/industry-setup";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { checkSlug, normalizeSlug, isReservedSlug } from "@/api/_lib/slug";
import { logTrafficEvent } from "@/lib/platform-analytics";
import { clientIpFromRequest } from "@/lib/geo";
import { bindMerchantReferral, parseReferralCookie } from "@/lib/partners";
import { normalizePhone } from "@/lib/phone";
import { sendTenantWelcomeWhatsapp } from "@/lib/whatsapp-messaging";
import { DEFAULT_WHATSAPP_SETTINGS } from "@/lib/whatsapp-settings";

function getDefaultTagline(industry, template, businessName) {
  const name = businessName?.trim() || "Your Business";
  const key = String(industry || template || "").toLowerCase();

  const taglines = {
    bakery: "Freshly baked with love",
    restaurant: "Delicious food, served fresh",
    cafe: "Brewed with love, served with a smile",
    "tiffin-service": "Homely food, delivered daily",
    tiffin: "Homely food, delivered daily",
    "cloud-kitchen": "Fresh food, straight to your door",
    cloud_kitchen: "Fresh food, straight to your door",
    "ice-cream": "Scoops of happiness",
    ice_cream: "Scoops of happiness",
    florist: "Flowers for every occasion",
    boutique: "Style that speaks for itself",
    "local-shop": "Everyday essentials, curated with care",
    retail: "Everyday essentials, curated with care",
    "gift-shop": "Perfect gifts for every occasion",
    "home-decor": "Beautiful spaces, thoughtful decor",
    stationery: "All your stationery needs in one place",
    salon: "Look good. Feel even better.",
    spa: "Relax. Rejuvenate. Refresh.",
    "pet-grooming": "Pampering your furry friends",
    pet_grooming: "Pampering your furry friends",
    gym: "Train. Transform. Thrive.",
    hotel: "Comfortable stays, warm hospitality",
    "guest-house": "Your home away from home",
    guest_house: "Your home away from home",
    coworking: "Work your way",
    laundry: "Fresh. Clean. Delivered.",
    local_services: "Reliable services at your doorstep",
    other: "Made with love",
  };

  if (taglines[key]) return taglines[key];
  return `Order from ${name}`;
}

/**
 * Pinpoint captured from the signup address field. Coordinates are validated
 * rather than trusted from the client, and the map link is rebuilt from them
 * so arbitrary URLs never reach the database. Stored for future delivery
 * tracking; the merchant only sees the readable address / a map link.
 */
function sanitizeSignupLocation(location, address) {
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    address: String(location?.address || address || "")
      .trim()
      .slice(0, 150),
    mapsUrl: `https://www.google.com/maps?q=${latitude},${longitude}`,
    capturedAt: new Date().toISOString(),
  };
}

/** POST /api/signup/phone - OTP-verified phone signup. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  try {
    const body = await request.json();

    const {
      accessToken,
      pinSetupToken,
      template,
      industry,
      setup,
      businessName,
      slug,
      tagline,
      ownerName,
      whatsappNumber,
      phone,
      address,
      location,

      /* PARTNER REFERRAL (optional) */
      ref,
      visitorId,
      attribution,
    } = body;

    if (!ownerName?.trim()) {
      return err("Your name is required", 400);
    }

    if (!businessName?.trim()) {
      return err("Business name is required", 400);
    }

    if (!slug?.trim()) {
      return err("Storefront name is required", 400);
    }

    if (!whatsappNumber) {
      return err("WhatsApp number is required", 400);
    }

    const cleanWhatsapp = normalizePhone(whatsappNumber);

    if (!cleanWhatsapp) {
      return err("Enter a valid WhatsApp number", 400);
    }

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return err("Enter a valid phone number", 400);
    }

    /*
     * The "Other" industry stores the visitor's own words as the business
     * type. It is required (that label is what the storefront and dashboard
     * show), so it is refused before spending an OTP verification round-trip.
     */
    if (industry === CUSTOM_INDUSTRY_SLUG) {
      const businessType = String(setup?.businessType || "").trim();

      if (businessType.length < 2) {
        return err("Please tell us your business type", 400);
      }
    }

    try {
      await verifyPhoneAccessToken(accessToken, cleanPhone);
    } catch (verificationError) {
      return err(verificationError.message || "Phone verification failed", 401);
    }

    /* PIN setup from the login screen is optional, but a supplied token must
       be the one this server signed for the same verified phone number. */
    let loginPinHash = null;

    if (pinSetupToken) {
      const pinSetup = verifyToken(pinSetupToken);

      if (
        !pinSetup ||
        pinSetup.purpose !== "business_signup_pin" ||
        pinSetup.phone !== cleanPhone ||
        !pinSetup.loginPinHash
      ) {
        return err(
          "Your PIN setup has expired. Please verify your number again.",
          400,
        );
      }

      loginPinHash = pinSetup.loginPinHash;
    }

    const email = null;
    const cleanLocation = sanitizeSignupLocation(location, address);

    const cleanSlug = normalizeSlug(slug);

    if (cleanSlug.length < 3) {
      return err("Storefront name must be at least 3 characters", 400);
    }

    if (isReservedSlug(cleanSlug)) {
      return err(
        "This storefront name is reserved. Please choose another name.",
        409,
      );
    }

    const slugCheck = await checkSlug(db, cleanSlug);

    if (!slugCheck.available) {
      return err(slugCheck.error || "Storefront name is already taken", 409);
    }

    /*
     * Resolve the storefront template. An explicit industry always wins
     * (the signup UI sends both so the tenant keeps its industry identity
     * even when several industries share one layout). Unknown industries
     * fall back to the requested template, then to bakery.
     */
    const cleanIndustry = isKnownIndustry(industry) ? industry : null;

    const resolvedTemplate = cleanIndustry
      ? getIndustryTemplate(cleanIndustry)
      : template || "bakery";

    const industrySetup = cleanIndustry
      ? sanitizeIndustrySetup(cleanIndustry, setup)
      : {};

    const themeCfg = buildStarter(resolvedTemplate);

    if (!themeCfg) {
      return err("Invalid storefront template", 400);
    }

    const theme = {
      primary: themeCfg.theme.primaryColor,
      accent: themeCfg.theme.accentColor,
      tint: themeCfg.theme.bgTint,
      banner: themeCfg.theme.banner,
    };

    const tenantId = uuid();
    const userId = uuid();

    await db.query("BEGIN");

    try {
      await db.query(
        `
          INSERT INTO tenants (
            id,
            slug,
            name,
            tagline,
            template,
            industry,
            "industrySetup",
            logo,
            banner,
            "primaryColor",
            "accentColor",
            "bgTint",
            "whatsappNumber",
            phone,
            email,
            address,
            location,
            "businessHours",
            "deliveryFee",
            "minOrder",
            "prepTimeMins",
            "socialLinks",
            "seoTitle",
            "seoDesc",
            "whatsappSettings"
          )
          VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,
            $15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25
          )
        `,
        [
          tenantId,
          cleanSlug,
          businessName.trim(),
          tagline?.trim() ||
            getDefaultTagline(cleanIndustry, resolvedTemplate, businessName),
          resolvedTemplate,
          cleanIndustry,
          jsonValue(industrySetup),
          "",
          theme.banner,
          theme.primary,
          theme.accent,
          theme.tint,
          cleanWhatsapp,
          cleanPhone,
          email,
          address?.trim() || "",
          jsonValue(cleanLocation),
          jsonValue({
            open: "09:00",
            close: "21:00",
            days: "Mon-Sun",
          }),
          40,
          199,
          30,
          jsonValue({
            instagram: "",
            facebook: "",
          }),
          businessName.trim(),
          tagline?.trim() ||
            getDefaultTagline(cleanIndustry, resolvedTemplate, businessName),
          jsonValue(DEFAULT_WHATSAPP_SETTINGS),
        ],
      );

      /* Fresh "Other" tenants start with an empty catalogue - their business
       * type is unknown, so placeholder categories would be guesswork. */
      if (cleanIndustry !== CUSTOM_INDUSTRY_SLUG) {
        await createStarterCatalog(db, tenantId, resolvedTemplate);
      }

      /*
       * Hotels and guest houses are built around rooms, so start them with
       * two room types instead of an empty Resources screen.
       */
      await seedDefaultAccommodationResources(db, tenantId, {
        template: resolvedTemplate,
        industry: cleanIndustry,
      });

      await db.query(
        `
          INSERT INTO users (
            id,
            "tenantId",
            email,
            "passwordHash",
            "loginPinHash",
            name,
            role,
            phone
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        `,
        [
          userId,
          tenantId,
          email,
          null,
          loginPinHash,
          ownerName.trim(),
          "owner",
          cleanPhone,
        ],
      );

      await db.query("COMMIT");
    } catch (databaseError) {
      await db.query("ROLLBACK");

      console.error("Phone signup database error:", databaseError);

      throw databaseError;
    }

    /*
     * Welcome WhatsApp - best effort, AFTER the tenant/user transaction has
     * committed. The helper never throws, so messaging cannot fail a signup.
     */
    await sendTenantWelcomeWhatsapp({
      tenantId,
      name: businessName.trim(),
      slug: cleanSlug,
      phone: cleanWhatsapp || cleanPhone,
    }).catch((error) => console.error("PHONE SIGNUP WHATSAPP ERROR:", error));

    /*
     * Partner attribution - first-touch, immutable, best-effort. The
     * cookie carries `CODE~issuedAt`; the body's `ref` wins as the code,
     * and its click time is only trusted when the cookie names the same
     * code (otherwise the timestamp belongs to a different link).
     */
    const cookieRef = request.cookies?.get?.("indocia-ref")?.value || null;

    const parsedCookie = parseReferralCookie(cookieRef);

    const bodyRef = String(ref || "").trim();

    const referralCode = bodyRef || parsedCookie.code || "";

    const clickedAt =
      !bodyRef || bodyRef.toUpperCase() === parsedCookie.code
        ? parsedCookie.clickedAt
        : null;

    if (referralCode) {
      await bindMerchantReferral({
        tenantId,
        ownerPhone: cleanPhone,
        code: referralCode,
        clickedAt,
        channel: bodyRef ? "link" : "cookie",
      });
    }

    const token = signToken({
      userId,
      tenantId,
      role: "owner",
      email,
      name: ownerName.trim(),
    });

    logTrafficEvent({
      visitorId,
      tenantSlug: cleanSlug,
      eventType: "signup_completed",
      pagePath: "/signup",
      userAgent: request.headers.get("user-agent") || undefined,
      referrer: request.headers.get("referer") || undefined,
      utmSource: attribution?.utmSource,
      utmMedium: attribution?.utmMedium,
      utmCampaign: attribution?.utmCampaign,
      ip: clientIpFromRequest(request),
    });

    return json({
      token,

      user: {
        id: userId,
        email,
        name: ownerName.trim(),
        role: "owner",
        tenantId,
      },

      tenant: {
        id: tenantId,
        slug: cleanSlug,
        name: businessName.trim(),
        template: resolvedTemplate,
        industry: cleanIndustry,
        industrySetup,
        primaryColor: theme.primary,
        accentColor: theme.accent,
      },
    });
  } catch (error) {
    console.error("Phone signup error:", error);

    logTrafficEvent({
      eventType: "signup_failed",
      pagePath: "/signup",
      userAgent: request.headers.get("user-agent") || undefined,
      referrer: request.headers.get("referer") || undefined,
      ip: clientIpFromRequest(request),
    });

    return err(error?.message || "Signup failed", 500);
  }
}
