import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/mongodb";
import { withTransaction } from "@/lib/transaction.mjs";
import { buildStarter } from "@/lib/templates";
import { createStarterCatalog } from "@/lib/catalog";
import { seedDefaultAccommodationResources } from "@/lib/accommodation-resources";
import {
  BUSINESS_TOKEN_AUDIENCE,
  hashPassword,
  signToken,
} from "@/lib/auth";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { checkSlug, normalizeSlug } from "@/api/_lib/slug";
import { logTrafficEvent } from "@/lib/platform-analytics";
import { clientIpFromRequest } from "@/lib/geo";
import { bindMerchantReferral, parseReferralCookie } from "@/lib/partners";
import { normalizePhone } from "@/lib/phone";
import { sendTenantWelcomeWhatsapp } from "@/lib/whatsapp-messaging";
import { DEFAULT_WHATSAPP_SETTINGS } from "@/lib/whatsapp-settings";
import {
  CUSTOM_INDUSTRY_SLUG,
  getIndustryTemplate,
  isKnownIndustry,
  sanitizeIndustrySetup,
} from "@/lib/industry-setup";
import { publicLimitResponse } from "@/api/_lib/public-limit";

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

/** POST /api/signup - email-based storefront signup. */
export async function POST(request) {
  const db = getDb();

  const body = await request.json();
  const limited = await publicLimitResponse(request, "signup");
  if (limited) return limited;

  const {
    template,
    industry,
    setup,
    businessName,
    slug: requestedSlug,
    tagline,

    // USER
    ownerName,
    ownerEmail,
    ownerPhone,
    password,

    // BUSINESS
    businessWhatsapp,
    businessPhone,
    businessEmail,
    address,

    // PARTNER REFERRAL (optional) - a code from a partner/agent link.
    ref,
  } = body;

  if (
    !businessName?.trim() ||
    !ownerName?.trim() ||
    !ownerEmail?.trim() ||
    !password ||
    !businessWhatsapp
  ) {
    return err("Missing required fields", 400);
  }

  if (password.length < 6) {
    return err("Password must be at least 6 characters", 400);
  }

  const cleanOwnerEmail = String(ownerEmail).toLowerCase().trim();

  const cleanBusinessEmail = String(businessEmail || ownerEmail)
    .toLowerCase()
    .trim();

  const cleanOwnerPhone = ownerPhone ? normalizePhone(ownerPhone) : "";

  const cleanBusinessWhatsapp = normalizePhone(businessWhatsapp);

  const cleanBusinessPhone = businessPhone ? normalizePhone(businessPhone) : "";

  if (!cleanBusinessWhatsapp) {
    return err("Enter a valid business WhatsApp number", 400);
  }

  if (
    (ownerPhone && !cleanOwnerPhone) ||
    (businessPhone && !cleanBusinessPhone)
  ) {
    return err("Enter a valid phone number", 400);
  }

  /* USER EMAIL */

  const { rows: existingUserRows } = await db.query(
    `
        SELECT id
        FROM users
        WHERE email = $1
        LIMIT 1
      `,
    [cleanOwnerEmail],
  );

  if (existingUserRows.length) {
    return err("Email already registered", 409);
  }

  /* SLUG */

  const generatedSlug =
    normalizeSlug(requestedSlug) || normalizeSlug(businessName);

  if (!generatedSlug) {
    return err("Unable to generate storefront name", 400);
  }

  const slugCheck = await checkSlug(db, generatedSlug);

  if (!slugCheck.available) {
    return err(slugCheck.error || "Storefront name is not available", 409);
  }

  const slug = generatedSlug;

  /* TEMPLATE + INDUSTRY */ const cleanIndustry = isKnownIndustry(industry)
    ? industry
    : null;

  /*
   * The "Other" industry stores the visitor's own words as the business
   * type - without it the tenant would have no label at all, so it is
   * refused before anything is written.
   */
  if (cleanIndustry === CUSTOM_INDUSTRY_SLUG) {
    const businessType = String(setup?.businessType || "").trim();

    if (businessType.length < 2) {
      return err("Please tell us your business type", 400);
    }
  }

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

  try {
    await withTransaction(db, async (client) => {
      const db = client;

      /* TENANT */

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
            $15,$16,$17,$18,$19,$20,$21,$22,$23,$24
          )
        `,
        [
          tenantId,
          slug,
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
          cleanBusinessWhatsapp,
          cleanBusinessPhone,
          cleanBusinessEmail,
          address?.trim() || "",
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

      /* Fresh "Other" tenants get a genuinely empty catalogue - their
       * business type is unknown, so even generic placeholder categories
       * would be guesswork. An admin who later changes an existing store to
       * "Other" with catalog replacement still gets the generic placeholder
       * catalog (see the platform type-change route). */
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

      /* USER */

      await db.query(
        `
          INSERT INTO users (
            id,
            "tenantId",
            email,
            "passwordHash",
            name,
            phone,
            role
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7)
        `,
        [
          userId,
          tenantId,
          cleanOwnerEmail,
          hashPassword(password),
          ownerName.trim(),
          cleanOwnerPhone,
          "owner",
        ],
      );

    });
  } catch (databaseError) {
    console.error("Signup database error:", databaseError);

    return err(databaseError?.message || "Signup failed", 500);
  }

  /*
   * Welcome WhatsApp - best effort, AFTER the tenant/user transaction has
   * committed. The helper never throws, so messaging cannot fail a signup.
   */
  await sendTenantWelcomeWhatsapp({
    tenantId,
    name: businessName.trim(),
    slug,
    phone: cleanBusinessWhatsapp || cleanBusinessPhone,
  }).catch((error) => console.error("SIGNUP WHATSAPP ERROR:", error));

  /*
   * Partner attribution. First-touch and immutable, and strictly
   * best-effort: an unknown code or a self-referral must never undo a
   * signup that has already been committed. The cookie carries
   * `CODE~issuedAt` for the attribution window; the body's `ref` wins as
   * the code, and its click time is only trusted when the cookie agrees.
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
      ownerPhone: cleanOwnerPhone,
      code: referralCode,
      clickedAt,
      channel: bodyRef ? "link" : "cookie",
    });
  }

  logTrafficEvent({
    tenantSlug: slug,
    eventType: "signup_completed",
    pagePath: "/signup",
    userAgent: request.headers.get("user-agent") || undefined,
    referrer: request.headers.get("referer") || undefined,
    ip: clientIpFromRequest(request),
  });

  const token = signToken({
    aud: BUSINESS_TOKEN_AUDIENCE,
    userId,
    tenantId,
    role: "owner",
    email: cleanOwnerEmail,
    name: ownerName.trim(),
    phone: cleanOwnerPhone,
  });

  return json({
    token,

    user: {
      id: userId,
      name: ownerName.trim(),
      email: cleanOwnerEmail,
      phone: cleanOwnerPhone,
      role: "owner",
      tenantId,
    },

    tenant: {
      id: tenantId,
      slug,
      name: businessName.trim(),
      email: cleanBusinessEmail,
      phone: cleanBusinessPhone,
      whatsappNumber: cleanBusinessWhatsapp,
      primaryColor: theme.primary,
      accentColor: theme.accent,
      template: resolvedTemplate,
      industry: cleanIndustry,
      industrySetup,
    },
  });
}
