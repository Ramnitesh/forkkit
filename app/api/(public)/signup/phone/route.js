import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { buildStarter } from "@/lib/templates";
import { createStarterCatalog } from "@/lib/catalog";
import { signToken } from "@/lib/auth";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { checkSlug, normalizeSlug, isReservedSlug } from "@/api/_lib/slug";
import { logTrafficEvent } from "@/lib/platform-analytics";
import { clientIpFromRequest } from "@/lib/geo";

/** POST /api/signup/phone — OTP-verified phone signup. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  try {
    const body = await request.json();

    const {
      accessToken,
      template,
      businessName,
      slug,
      tagline,
      ownerName,
      whatsappNumber,
      phone,
      address,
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

    const cleanWhatsapp = String(whatsappNumber).replace(/\D/g, "");

    if (cleanWhatsapp.length !== 10) {
      return err("WhatsApp number must be 10 digits", 400);
    }

    const cleanPhone = String(phone || "").replace(/\D/g, "");

    if (cleanPhone.length !== 10) {
      return err("Phone number must be 10 digits", 400);
    }

    try {
      await verifyPhoneAccessToken(accessToken, cleanPhone);
    } catch (verificationError) {
      return err(
        verificationError.message || "Phone verification failed",
        401,
      );
    }

    const email = null;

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

    const themeCfg = buildStarter(template);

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
            "seoDesc"
          )
          VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
            $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
          )
        `,
        [
          tenantId,
          cleanSlug,
          businessName.trim(),
          tagline?.trim() || "Made with love",
          template || "bakery",
          "",
          theme.banner,
          theme.primary,
          theme.accent,
          theme.tint,
          cleanWhatsapp,
          String(phone || "").replace(/\D/g, ""),
          email,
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
          tagline?.trim() || `Order from ${businessName.trim()}`,
        ],
      );

      await createStarterCatalog(db, tenantId, template || "bakery");

      await db.query(
        `
          INSERT INTO users (
            id,
            "tenantId",
            email,
            "passwordHash",
            name,
            role,
            phone
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7)
        `,
        [
          userId,
          tenantId,
          email,
          null,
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

    const token = signToken({
      userId,
      tenantId,
      role: "owner",
      email,
      name: ownerName.trim(),
    });

    logTrafficEvent({
      tenantSlug: cleanSlug,
      eventType: "signup_attempt",
      pagePath: "/signup",
      userAgent: request.headers.get("user-agent") || undefined,
      referrer: request.headers.get("referer") || undefined,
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
        template: template,
        primaryColor: theme.primary,
        accentColor: theme.accent,
      },
    });
  } catch (error) {
    console.error("Phone signup error:", error);

    return err(error?.message || "Signup failed", 500);
  }
}