import { NextResponse } from "next/server";
import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { seedIfEmpty } from "@/lib/seed";
import {
  signToken,
  verifyToken,
  hashPassword,
  verifyPassword,
  extractToken,
} from "@/lib/auth";
import { buildStarter } from "@/lib/templates";
import { formatDateTime } from "@/lib/utils";

/* =========================================================
   GOOGLE
========================================================= */

let googleClientPromise;

function getGoogleClient() {
  googleClientPromise ??= import("google-auth-library").then(
    ({ OAuth2Client }) => new OAuth2Client(process.env.GOOGLE_CLIENT_ID),
  );

  return googleClientPromise;
}

async function uploadImage(...args) {
  const cloudinary = await import("@/lib/cloudinary");
  return cloudinary.uploadImage(...args);
}

async function deleteImage(...args) {
  const cloudinary = await import("@/lib/cloudinary");
  return cloudinary.deleteImage(...args);
}

async function deleteFolder(...args) {
  const cloudinary = await import("@/lib/cloudinary");
  return cloudinary.deleteFolder(...args);
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const json = (data, status = 200) => NextResponse.json(data, { status });

const publicJson = (data, maxAge = 60) =>
  NextResponse.json(data, {
    status: 200,
    headers: {
      "Cache-Control": `public, max-age=${maxAge}, stale-while-revalidate=300`,
    },
  });

const err = (msg, status = 400) =>
  NextResponse.json({ error: msg }, { status });

function jsonValue(value) {
  if (value === undefined || value === null) return null;

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return value;
}

/* =========================================================
   RESERVED SLUGS
========================================================= */

const RESERVED_SLUGS = [
  "shop",
  "store",
  "hotel",
  "saloon",
  "salon",
  "restaurant",
  "cafe",
  "bakery",
  "food",
  "foods",
  "tiffin",
  "kitchen",
  "cloudkitchen",
  "market",
  "freshmarket",
  "business",
  "businesses",
  "company",
  "admin",
  "administrator",
  "login",
  "signup",
  "signin",
  "register",
  "account",
  "user",
  "users",
  "api",
  "www",
  "mail",
  "support",
  "help",
  "contact",
  "about",
  "home",
  "product",
  "products",
  "category",
  "categories",
  "checkout",
  "cart",
  "order",
  "orders",
  "payment",
  "payments",
  "dashboard",
  "settings",
  "profile",
  "test",
  "demo",
  "dev",
  "development",
  "staging",
  "app",
  "indocia",
];

/* =========================================================
   ROLE CONSTANTS
========================================================= */

const BUSINESS_WRITE_ROLES = ["owner", "manager", "super_admin"];

const BUSINESS_ADMIN_ROLES = ["owner", "manager", "super_admin"];

/* =========================================================
   SLUG HELPERS
========================================================= */

function normalizeSlug(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

function isReservedSlug(slug) {
  return RESERVED_SLUGS.includes(slug);
}

async function checkSlug(db, slug) {
  const normalizedSlug = normalizeSlug(slug);

  if (!normalizedSlug) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "Slug is required",
    };
  }

  if (normalizedSlug.length < 3) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "Slug must be at least 3 characters",
    };
  }

  if (isReservedSlug(normalizedSlug)) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "This name is reserved. Please choose another name.",
    };
  }

  const { rows } = await db.query(
    `
      SELECT id
      FROM tenants
      WHERE slug = $1
      LIMIT 1
    `,
    [normalizedSlug],
  );

  if (rows.length) {
    return {
      available: false,
      slug: normalizedSlug,
      error: "This storefront name is already taken",
    };
  }

  return {
    available: true,
    slug: normalizedSlug,
    error: null,
  };
}

/* =========================================================
   AUTH
========================================================= */

async function requireAuth(request, roles = null) {
  const token = extractToken(request);
  const payload = verifyToken(token);

  if (!payload) {
    return {
      error: err("unauthorized", 401),
    };
  }

  if (roles && !roles.includes(payload.role)) {
    return {
      error: err("forbidden", 403),
    };
  }

  return {
    user: payload,
  };
}

/* =========================================================
   UPDATE HELPER
========================================================= */

function buildUpdate(body, allowedFields) {
  const set = [];
  const values = [];

  for (const key of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      set.push(`"${key}"=$${values.length + 1}`);
      values.push(jsonValue(body[key]));
    }
  }

  return {
    set,
    values,
  };
}

/* =========================================================
   CATEGORY HELPERS
========================================================= */

function normalizeCategoryTemplate(body) {
  const customVariants = (body.customVariants || [])
    .map((variant) => ({
      name: String(variant.name || "").trim(),
      options: (variant.options || [])
        .map((option) => ({
          label: String(option.label || "").trim(),
        }))
        .filter((option) => option.label),
    }))
    .filter((variant) => variant.name && variant.options.length);

  const customAddons = (body.customAddons || [])
    .map((addon) => ({
      name: String(addon.name || "").trim(),
    }))
    .filter((addon) => addon.name);

  const customFlags = body.customFlags || {};

  return {
    customVariants,
    customAddons,
    customFlags,
  };
}

/* =========================================================
   TENANT RESPONSE
========================================================= */

async function getTenantById(db, tenantId) {
  const { rows } = await db.query(
    `
      SELECT
        id,
        slug,
        name,
        tagline,
        logo,
        banner,
        "primaryColor",
        "accentColor",
        "bgTint",
        "whatsappNumber",
        phone,
        email AS "businessEmail",
        address,
        "businessHours",
        "deliveryFee",
        "minOrder",
        "prepTimeMins",
        "socialLinks",
        "seoTitle",
        "seoDesc",
        template
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

/* =========================================================
   ROUTE
========================================================= */

async function route(request, method, segments) {
  const db = getDb();

  await ensureSchema();

  const path = "/" + (segments || []).join("/");

  /* =======================================================
     SEED
  ======================================================= */

  if (path === "/seed" && method === "POST") {
    const result = await seedIfEmpty();
    return json(result);
  }

  /* =======================================================
     HEALTH
  ======================================================= */

  if (path === "/health" && method === "GET") {
    return json({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  }

  /* =======================================================
     CHECK SLUG
  ======================================================= */

  if (path === "/check-slug" && method === "GET") {
    const { searchParams } = new URL(request.url);

    const slug = searchParams.get("slug") || "";

    try {
      const result = await checkSlug(db, slug);

      return json(result);
    } catch (error) {
      console.error("Slug check error:", error);

      return err("Unable to check storefront name", 500);
    }
  }

  /* =======================================================
     SIGNUP
     POST /api/signup
  ======================================================= */

  if (path === "/signup" && method === "POST") {
    const body = await request.json();

    const {
      template,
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

    const cleanOwnerPhone = String(ownerPhone || "").replace(/\D/g, "");

    const cleanBusinessWhatsapp = String(businessWhatsapp).replace(/\D/g, "");

    const cleanBusinessPhone = String(businessPhone || "").replace(/\D/g, "");

    if (cleanBusinessWhatsapp.length !== 10) {
      return err("Business WhatsApp number must be 10 digits", 400);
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

    /* TEMPLATE */

    const themeCfg = buildStarter(template || "bakery");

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
      /* TENANT */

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
          slug,
          businessName.trim(),
          tagline?.trim() || "Made with love",
          template || "bakery",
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
          tagline?.trim() || `Order from ${businessName.trim()}`,
        ],
      );

      /* CATEGORIES */

      const catDocs = (themeCfg.categories || []).map((category, index) => ({
        id: uuid(),
        tenantId,
        name: category.name,
        orderIndex: index + 1,
        icon: category.icon,
      }));

      for (const category of catDocs) {
        await db.query(
          `
            INSERT INTO categories (
              id,
              "tenantId",
              name,
              "orderIndex",
              icon,
              "customVariants",
              "customAddons",
              "customFlags"
            )
            VALUES (
              $1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb
            )
          `,
          [
            category.id,
            category.tenantId,
            category.name,
            category.orderIndex,
            category.icon,
            JSON.stringify([]),
            JSON.stringify([]),
            JSON.stringify({}),
          ],
        );
      }

      const catIdByName = Object.fromEntries(
        catDocs.map((category) => [category.name, category.id]),
      );

      /* PRODUCTS */

      const prodDocs = (themeCfg.products || [])
        .map((product) => ({
          id: uuid(),
          tenantId,
          categoryId: catIdByName[product.cat],
          name: product.name,
          description: product.description || "",
          images: product.images || [],
          price: product.price,
          discountPrice: product.discountPrice || null,
          rating: product.rating || null,
          badges: product.badges || [],
          available: true,
          diet: product.diet || "veg",
          allowCakeMessage: !!product.allowCakeMessage,
          variants: (product.variants || []).map((variant) => ({
            id: uuid(),
            name: variant.name,
            options: variant.options,
          })),
          addons: (product.addons || []).map((addon) => ({
            id: uuid(),
            name: addon.name,
            price: addon.price,
          })),
        }))
        .filter((product) => product.categoryId);

      for (const product of prodDocs) {
        await db.query(
          `
            INSERT INTO products (
              id,
              "tenantId",
              "categoryId",
              name,
              description,
              images,
              price,
              "discountPrice",
              rating,
              badges,
              available,
              diet,
              "allowCakeMessage",
              variants,
              addons
            )
            VALUES (
              $1,$2,$3,$4,$5,$6,$7,$8,
              $9,$10,$11,$12,$13,$14,$15
            )
          `,
          [
            product.id,
            product.tenantId,
            product.categoryId,
            product.name,
            product.description,
            jsonValue(product.images),
            product.price,
            product.discountPrice,
            product.rating,
            jsonValue(product.badges),
            product.available,
            product.diet,
            product.allowCakeMessage,
            jsonValue(product.variants),
            jsonValue(product.addons),
          ],
        );
      }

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

      await db.query("COMMIT");
    } catch (databaseError) {
      await db.query("ROLLBACK");

      console.error("Signup database error:", databaseError);

      return err(databaseError?.message || "Signup failed", 500);
    }

    const token = signToken({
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
        template: template || "bakery",
      },
    });
  }

  /* =======================================================
     GOOGLE SIGNUP
  ======================================================= */

  if (path === "/signup/google" && method === "POST") {
    try {
      const body = await request.json();

      const {
        credential,
        template,
        businessName,
        slug,
        tagline,
        ownerName,
        whatsappNumber,
        phone,
        address,
      } = body;

      if (!credential) {
        return err("Google credential is required", 400);
      }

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

      if (!process.env.GOOGLE_CLIENT_ID) {
        return err("Google authentication is not configured", 500);
      }

      let ticket;

      try {
        ticket = await (
          await getGoogleClient()
        ).verifyIdToken({
          idToken: credential,
          audience: process.env.GOOGLE_CLIENT_ID,
        });
      } catch (googleError) {
        console.error("Google ID token verification failed:", googleError);

        return err("Invalid Google credential", 401);
      }

      const googleUser = ticket.getPayload();

      if (!googleUser) {
        return err("Unable to read Google account", 401);
      }

      const googleId = googleUser.sub;

      const email = String(googleUser.email || "")
        .toLowerCase()
        .trim();

      if (!googleId || !email) {
        return err("Invalid Google account", 401);
      }

      if (!googleUser.email_verified) {
        return err("Google email is not verified", 401);
      }

      const { rows: existingUsers } = await db.query(
        `
          SELECT id
          FROM users
          WHERE LOWER(email) = $1
          LIMIT 1
        `,
        [email],
      );

      if (existingUsers.length) {
        return err(
          "An account already exists with this Google email. Please sign in.",
          409,
        );
      }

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

        const catDocs = (themeCfg.categories || []).map((category, index) => ({
          id: uuid(),
          tenantId,
          name: category.name,
          orderIndex: index + 1,
          icon: category.icon,
        }));

        for (const category of catDocs) {
          await db.query(
            `
              INSERT INTO categories (
                id,
                "tenantId",
                name,
                "orderIndex",
                icon,
                "customVariants",
                "customAddons",
                "customFlags"
              )
              VALUES (
                $1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb
              )
            `,
            [
              category.id,
              category.tenantId,
              category.name,
              category.orderIndex,
              category.icon,
              JSON.stringify([]),
              JSON.stringify([]),
              JSON.stringify({}),
            ],
          );
        }

        const catIdByName = Object.fromEntries(
          catDocs.map((category) => [category.name, category.id]),
        );

        const prodDocs = (themeCfg.products || [])
          .map((product) => ({
            id: uuid(),
            tenantId,
            categoryId: catIdByName[product.cat],
            name: product.name,
            description: product.description || "",
            images: product.images || [],
            price: product.price,
            discountPrice: product.discountPrice || null,
            rating: product.rating || null,
            badges: product.badges || [],
            available: true,
            diet: product.diet || "veg",
            allowCakeMessage: !!product.allowCakeMessage,
            variants: (product.variants || []).map((variant) => ({
              id: uuid(),
              name: variant.name,
              options: variant.options,
            })),
            addons: (product.addons || []).map((addon) => ({
              id: uuid(),
              name: addon.name,
              price: addon.price,
            })),
          }))
          .filter((product) => product.categoryId);

        for (const product of prodDocs) {
          await db.query(
            `
              INSERT INTO products (
                id,
                "tenantId",
                "categoryId",
                name,
                description,
                images,
                price,
                "discountPrice",
                rating,
                badges,
                available,
                diet,
                "allowCakeMessage",
                variants,
                addons
              )
              VALUES (
                $1,$2,$3,$4,$5,$6,$7,$8,
                $9,$10,$11,$12,$13,$14,$15
              )
            `,
            [
              product.id,
              product.tenantId,
              product.categoryId,
              product.name,
              product.description,
              jsonValue(product.images),
              product.price,
              product.discountPrice,
              product.rating,
              jsonValue(product.badges),
              product.available,
              product.diet,
              product.allowCakeMessage,
              jsonValue(product.variants),
              jsonValue(product.addons),
            ],
          );
        }

        await db.query(
          `
            INSERT INTO users (
              id,
              "tenantId",
              email,
              "passwordHash",
              name,
              role,
              "googleId"
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7)
          `,
          [userId, tenantId, email, null, ownerName.trim(), "owner", googleId],
        );

        await db.query("COMMIT");
      } catch (databaseError) {
        await db.query("ROLLBACK");

        console.error("Google signup database error:", databaseError);

        throw databaseError;
      }

      const token = signToken({
        userId,
        tenantId,
        role: "owner",
        email,
        name: ownerName.trim(),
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
      console.error("Google signup error:", error);

      return err(error?.message || "Google signup failed", 500);
    }
  }

  /* =======================================================
     BUSINESS LOGIN
  ======================================================= */

  if (path === "/business/login" && method === "POST") {
    const { email, password } = await request.json();

    const cleanEmail = String(email || "")
      .toLowerCase()
      .trim();

    if (!cleanEmail || !password) {
      return err("Email and password are required", 400);
    }

    const { rows: userRows } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          email,
          "passwordHash",
          name,
          phone,
          role
        FROM users
        WHERE email = $1
        LIMIT 1
      `,
      [cleanEmail],
    );

    const user = userRows[0];

    if (
      !user ||
      !user.passwordHash ||
      !verifyPassword(password, user.passwordHash)
    ) {
      return err("Invalid credentials", 401);
    }

    const token = signToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
      name: user.name,
      phone: user.phone || "",
    });

    /* PLATFORM ADMIN */

    if (user.role === "admin" && !user.tenantId) {
      return json({
        token,

        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || "",
          role: user.role,
          tenantId: null,
        },

        tenant: null,

        redirect: "/platform",
      });
    }

    /* BUSINESS */

    const tenant = await getTenantById(db, user.tenantId);

    if (!tenant) {
      return err("Tenant not found", 404);
    }

    return json({
      token,

      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
        tenantId: user.tenantId,
      },

      business: tenant,

      tenant,

      redirect: "/business",
    });
  }

  /* =======================================================
     BUSINESS GOOGLE LOGIN
  ======================================================= */

  if (path === "/business/auth/google" && method === "POST") {
    try {
      const { credential } = await request.json();

      if (!credential) {
        return err("Google credential is required", 400);
      }

      if (!process.env.GOOGLE_CLIENT_ID) {
        return err("Google authentication is not configured", 500);
      }

      const response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(
          credential,
        )}`,
      );

      if (!response.ok) {
        return err("Invalid Google credential", 401);
      }

      const googleUser = await response.json();

      if (googleUser.aud !== process.env.GOOGLE_CLIENT_ID) {
        return err("Invalid Google client", 401);
      }

      const email = String(googleUser.email || "")
        .toLowerCase()
        .trim();

      if (!email) {
        return err("Google account email not available", 401);
      }

      if (googleUser.email_verified !== "true") {
        return err("Google email is not verified", 401);
      }

      const { rows: userRows } = await db.query(
        `
          SELECT
            id,
            "tenantId",
            email,
            name,
            phone,
            role
          FROM users
          WHERE email = $1
          LIMIT 1
        `,
        [email],
      );

      const user = userRows[0];

      if (!user) {
        return err("No business account exists for this Google email", 403);
      }

      if (!BUSINESS_ADMIN_ROLES.includes(user.role)) {
        return err("You do not have business access", 403);
      }

      const tenant = await getTenantById(db, user.tenantId);

      if (!tenant) {
        return err("Tenant not found", 404);
      }

      const token = signToken({
        userId: user.id,
        tenantId: user.tenantId,
        role: user.role,
        email: user.email,
        name: user.name,
        phone: user.phone || "",
      });

      return json({
        token,

        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone || "",
          role: user.role,
          tenantId: user.tenantId,
        },

        business: tenant,

        tenant,

        redirect: "/business",
      });
    } catch (error) {
      console.error("Google business login error:", error);

      return err("Google login failed", 500);
    }
  }

  /* =======================================================
     BUSINESS ME
  ======================================================= */

  if (path === "/business/mee" && method === "GET") {
    const { user, error } = await requireAuth(request);

    if (error) return error;

    const { rows: userRows } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          email,
          name,
          phone,
          role
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [user.userId],
    );

    const loggedInUser = userRows[0];

    if (!loggedInUser) {
      return err("User not found", 404);
    }

    const business = await getTenantById(db, loggedInUser.tenantId);

    if (!business) {
      return err("Business not found", 404);
    }

    return json({
      user: {
        id: loggedInUser.id,
        name: loggedInUser.name,
        email: loggedInUser.email,
        phone: loggedInUser.phone || "",
        role: loggedInUser.role,
        tenantId: loggedInUser.tenantId,
      },

      business,

      // backward compatibility
      tenant: business,
    });
  }

  /* =======================================================
     BUSINESS USER PROFILE
  ======================================================= */

  if (path === "/business/user" && method === "PUT") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    const body = await request.json();

    const name =
      body.name !== undefined ? String(body.name || "").trim() : undefined;

    const phone =
      body.phone !== undefined
        ? String(body.phone || "").replace(/\D/g, "")
        : undefined;

    if (name !== undefined && !name) {
      return err("Name is required", 400);
    }

    if (phone !== undefined && phone && phone.length !== 10) {
      return err("Phone number must be 10 digits", 400);
    }

    const setParts = [];
    const values = [];
    let index = 1;

    if (name !== undefined) {
      setParts.push(`"name"=$${index++}`);
      values.push(name);
    }

    if (phone !== undefined) {
      setParts.push(`"phone"=$${index++}`);
      values.push(phone);
    }

    if (!setParts.length) {
      return err("Nothing to update", 400);
    }

    values.push(user.userId);

    await db.query(
      `
        UPDATE users
        SET ${setParts.join(", ")}
        WHERE id=$${index}
      `,
      values,
    );

    const { rows } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          email,
          name,
          phone,
          role
        FROM users
        WHERE id=$1
      `,
      [user.userId],
    );

    return json({
      success: true,
      user: rows[0],
    });
  }

  /* =======================================================
     BUSINESS TENANT SETTINGS
  ======================================================= */

  if (path === "/business/tenant" && method === "PUT") {
    const { user, error } = await requireAuth(request, [
      "owner",
      "super_admin",
    ]);

    if (error) return error;

    const body = await request.json();

    const updateBody = {
      ...body,
    };

    if (Object.prototype.hasOwnProperty.call(body, "businessEmail")) {
      updateBody.email = body.businessEmail;

      delete updateBody.businessEmail;
    }

    const allowed = [
      "name",
      "tagline",
      "logo",
      "banner",
      "primaryColor",
      "accentColor",
      "bgTint",

      "whatsappNumber",
      "phone",
      "email",
      "address",

      "businessHours",
      "deliveryFee",
      "minOrder",
      "prepTimeMins",

      "socialLinks",
      "seoTitle",
      "seoDesc",
    ];

    const { set, values } = buildUpdate(updateBody, allowed);

    if (set.length) {
      await db.query(
        `
          UPDATE tenants
          SET ${set.join(", ")}
          WHERE id=$${values.length + 1}
        `,
        [...values, user.tenantId],
      );
    }

    const business = await getTenantById(db, user.tenantId);

    return json({
      success: true,

      business,

      // backward compatibility
      tenant: business,
    });
  }

  /* =======================================================
     PRODUCTS GET
  ======================================================= */

  if (path === "/business/products" && method === "GET") {
    const { user, error } = await requireAuth(request);

    if (error) return error;

    const { rows: products } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "categoryId",
          name,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          addons
        FROM products
        WHERE "tenantId"=$1
        ORDER BY name
      `,
      [user.tenantId],
    );

    const { rows: categories } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          name,
          "orderIndex" AS "order",
          icon,
          "customVariants",
          "customAddons",
          "customFlags"
        FROM categories
        WHERE "tenantId"=$1
        ORDER BY "orderIndex"
      `,
      [user.tenantId],
    );

    return json({
      products,
      categories,
    });
  }

  /* =======================================================
     PRODUCT CREATE
  ======================================================= */

  if (path === "/business/products" && method === "POST") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    const body = await request.json();

    if (!body.name?.trim()) {
      return err("Product name is required", 400);
    }

    const product = {
      id: uuid(),
      tenantId: user.tenantId,
      categoryId: body.categoryId || null,
      name: String(body.name).trim(),
      description: body.description || "",
      images: body.images || [],
      price: body.price ?? null,
      discountPrice: body.discountPrice ?? null,
      rating: body.rating ?? null,
      badges: body.badges || [],
      available: body.available !== false,
      diet: body.diet || "veg",
      allowCakeMessage: !!body.allowCakeMessage,
      variants: body.variants || [],
      addons: body.addons || [],
    };

    await db.query(
      `
        INSERT INTO products (
          id,
          "tenantId",
          "categoryId",
          name,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          addons
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,
          $9,$10,$11,$12,$13,$14,$15
        )
      `,
      [
        product.id,
        product.tenantId,
        product.categoryId,
        product.name,
        product.description,
        jsonValue(product.images),
        product.price,
        product.discountPrice,
        product.rating,
        jsonValue(product.badges),
        product.available,
        product.diet,
        product.allowCakeMessage,
        jsonValue(product.variants),
        jsonValue(product.addons),
      ],
    );

    return json({
      success: true,
      product,
    });
  }

  /* =======================================================
     PRODUCT UPDATE / DELETE
  ======================================================= */

  if (
    segments[0] === "business" &&
    segments[1] === "products" &&
    segments.length === 3
  ) {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    const productId = segments[2];

    if (method === "PUT") {
      const body = await request.json();

      const allowed = [
        "categoryId",
        "name",
        "description",
        "images",
        "price",
        "discountPrice",
        "rating",
        "badges",
        "available",
        "diet",
        "allowCakeMessage",
        "variants",
        "addons",
      ];

      const { set, values } = buildUpdate(body, allowed);

      if (!set.length) {
        return err("Nothing to update", 400);
      }

      await db.query(
        `
          UPDATE products
          SET ${set.join(", ")}
          WHERE id=$${values.length + 1}
          AND "tenantId"=$${values.length + 2}
        `,
        [...values, productId, user.tenantId],
      );

      return json({
        success: true,
      });
    }

    if (method === "DELETE") {
      await db.query(
        `
          DELETE FROM products
          WHERE id=$1
          AND "tenantId"=$2
        `,
        [productId, user.tenantId],
      );

      return json({
        success: true,
      });
    }
  }

  /* =======================================================
     CATEGORIES GET
  ======================================================= */

  if (path === "/business/categories" && method === "GET") {
    const { user, error } = await requireAuth(request);

    if (error) return error;

    const { rows: categories } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          name,
          "orderIndex" AS "order",
          icon,
          "customVariants",
          "customAddons",
          "customFlags"
        FROM categories
        WHERE "tenantId"=$1
        ORDER BY "orderIndex"
      `,
      [user.tenantId],
    );

    return json({
      categories,
    });
  }

  /* =======================================================
     CATEGORY CREATE
  ======================================================= */

  if (path === "/business/categories" && method === "POST") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    const body = await request.json();

    const name = String(body.name || "").trim();

    if (!name) {
      return err("Missing category name", 400);
    }

    const { customVariants, customAddons, customFlags } =
      normalizeCategoryTemplate(body);

    const { rows } = await db.query(
      `
        SELECT
          COALESCE(
            MAX("orderIndex"),
            0
          ) + 1 AS "nextOrder"
        FROM categories
        WHERE "tenantId"=$1
      `,
      [user.tenantId],
    );

    const orderIndex = Number(rows[0]?.nextOrder || 1);

    const id = uuid();

    await db.query(
      `
        INSERT INTO categories (
          id,
          "tenantId",
          name,
          "orderIndex",
          icon,
          "customVariants",
          "customAddons",
          "customFlags"
        )
        VALUES (
          $1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb
        )
      `,
      [
        id,
        user.tenantId,
        name,
        orderIndex,
        body.icon || null,
        JSON.stringify(customVariants),
        JSON.stringify(customAddons),
        JSON.stringify(customFlags),
      ],
    );

    const { rows: categoryRows } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          name,
          "orderIndex" AS "order",
          icon,
          "customVariants",
          "customAddons",
          "customFlags"
        FROM categories
        WHERE id=$1
      `,
      [id],
    );

    return json({
      success: true,
      category: categoryRows[0],
    });
  }

  /* =======================================================
     CATEGORY UPDATE / DELETE
  ======================================================= */

  if (
    segments[0] === "business" &&
    segments[1] === "categories" &&
    segments.length === 3
  ) {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    const categoryId = segments[2];

    if (method === "PUT") {
      const body = await request.json();

      const setParts = [];
      const values = [];
      let index = 1;

      if (body.name !== undefined) {
        setParts.push(`"name"=$${index++}`);
        values.push(String(body.name).trim());
      }

      if (body.icon !== undefined) {
        setParts.push(`"icon"=$${index++}`);
        values.push(body.icon);
      }

      if (body.orderIndex !== undefined) {
        setParts.push(`"orderIndex"=$${index++}`);
        values.push(Number(body.orderIndex));
      }

      if (body.customVariants !== undefined) {
        const { customVariants } = normalizeCategoryTemplate(body);

        setParts.push(`"customVariants"=$${index++}::jsonb`);

        values.push(JSON.stringify(customVariants));
      }

      if (body.customAddons !== undefined) {
        const { customAddons } = normalizeCategoryTemplate(body);

        setParts.push(`"customAddons"=$${index++}::jsonb`);

        values.push(JSON.stringify(customAddons));
      }

      if (body.customFlags !== undefined) {
        setParts.push(`"customFlags"=$${index++}::jsonb`);

        values.push(JSON.stringify(body.customFlags));
      }

      if (!setParts.length) {
        return err("Nothing to update", 400);
      }

      await db.query(
        `
          UPDATE categories
          SET ${setParts.join(", ")}
          WHERE id=$${index}
          AND "tenantId"=$${index + 1}
        `,
        [...values, categoryId, user.tenantId],
      );

      const { rows } = await db.query(
        `
          SELECT
            id,
            "tenantId",
            name,
            "orderIndex" AS "order",
            icon,
            "customVariants",
            "customAddons",
            "customFlags"
          FROM categories
          WHERE id=$1
          AND "tenantId"=$2
        `,
        [categoryId, user.tenantId],
      );

      return json({
        success: true,
        category: rows[0],
      });
    }

    if (method === "DELETE") {
      const { rows: productCount } = await db.query(
        `
          SELECT COUNT(*)::int AS count
          FROM products
          WHERE "categoryId"=$1
          AND "tenantId"=$2
        `,
        [categoryId, user.tenantId],
      );

      if (productCount[0].count > 0) {
        return err(
          `Cannot delete — ${productCount[0].count} product(s) still use this category. Move or delete them first.`,
          400,
        );
      }

      await db.query(
        `
          DELETE FROM categories
          WHERE id=$1
          AND "tenantId"=$2
        `,
        [categoryId, user.tenantId],
      );

      return json({
        success: true,
      });
    }
  }

  /* =======================================================
     ORDERS
  ======================================================= */

  if (path === "/business/orders" && method === "GET") {
    const { user, error } = await requireAuth(request);

    if (error) return error;

    const { rows: orders } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "tenantSlug",
          customer,
          mode,
          "scheduledAt",
          occasion,
          "cakeMessage",
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "createdAt"
        FROM orders
        WHERE "tenantId"=$1
        ORDER BY "createdAt" DESC
        LIMIT 100
      `,
      [user.tenantId],
    );

    return json({
      orders,
    });
  }

  /* =======================================================
     ANALYTICS
  ======================================================= */

  if (path === "/business/analytics" && method === "GET") {
    const { user, error } = await requireAuth(request);

    if (error) return error;

    const { rows: orders } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "tenantSlug",
          customer,
          mode,
          "scheduledAt",
          occasion,
          "cakeMessage",
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "createdAt"
        FROM orders
        WHERE "tenantId"=$1
        ORDER BY "createdAt" DESC
      `,
      [user.tenantId],
    );

    const now = new Date();

    const days = [];

    for (let i = 6; i >= 0; i--) {
      const start = new Date(now);

      start.setDate(start.getDate() - i);

      start.setHours(0, 0, 0, 0);

      const end = new Date(start);

      end.setDate(end.getDate() + 1);

      const dayOrders = orders.filter((order) => {
        if (!order.createdAt) {
          return false;
        }

        const created = new Date(order.createdAt);

        return created >= start && created < end;
      });

      const month = String(start.getMonth() + 1).padStart(2, "0");

      const day = String(start.getDate()).padStart(2, "0");

      days.push({
        date: `${month}-${day}`,
        orders: dayOrders.length,
        revenue: dayOrders.reduce(
          (sum, order) => sum + Number(order.total || 0),
          0,
        ),
      });
    }

    const productTotals = {};

    for (const order of orders) {
      if (!Array.isArray(order.items)) {
        continue;
      }

      for (const item of order.items) {
        if (!item?.name) {
          continue;
        }

        const qty = Number(item.qty || 0);

        productTotals[item.name] = (productTotals[item.name] || 0) + qty;
      }
    }

    const top = Object.entries(productTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, qty]) => ({
        name,
        qty,
      }));

    const totalOrders = orders.length;

    const totalRevenue = orders.reduce(
      (sum, order) => sum + Number(order.total || 0),
      0,
    );

    return json({
      days,
      top,
      totals: {
        orders: totalOrders,
        revenue: totalRevenue,
      },
    });
  }

  /* =======================================================
     TENANTS
  ======================================================= */

  if (path === "/tenants" && method === "GET") {
    const { rows: tenants } = await db.query(
      `
        SELECT
          id,
          slug,
          name,
          tagline,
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
        FROM tenants
        ORDER BY slug
      `,
    );

    return publicJson(
      {
        tenants,
      },
      60,
    );
  }

  /* =======================================================
     PUBLIC TENANT
  ======================================================= */

  if (segments[0] === "tenant" && segments.length === 2 && method === "GET") {
    const slug = segments[1];

    const { rows: tenantRows } = await db.query(
      `
    SELECT
      t.id,
      t.slug,
      t.name,
      t.tagline,
      t.logo,
      t.banner,
      t."primaryColor",
      t."accentColor",
      t."bgTint",
      t."whatsappNumber",
      t.phone,
      t.email,
      t.address,
      t."businessHours",
      t."deliveryFee",
      t."minOrder",
      t."prepTimeMins",
      t."socialLinks",
      t."seoTitle",
      t."seoDesc",
      t."template",

      CASE
        WHEN s.status = 'active'
          AND sp.active = TRUE
          AND (
            s."expiresAt" IS NULL
            OR s."expiresAt"::timestamptz > NOW()
          )
        THEN sp.name
        ELSE 'Starter'
      END AS "planName"

    FROM tenants t

    LEFT JOIN LATERAL (
      SELECT
        s.*
      FROM subscriptions s
      WHERE s."tenantId" = t.id
      ORDER BY s."createdAt" DESC NULLS LAST
      LIMIT 1
    ) s ON TRUE

    LEFT JOIN subscription_plans sp
      ON sp.id = s."planId"

    WHERE t.slug = $1
  `,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("tenant not found", 404);
    }

    const { rows: categories } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          name,
          "orderIndex" AS "order",
          icon,
          "customFlags"
        FROM categories
        WHERE "tenantId"=$1
        ORDER BY "orderIndex"
      `,
      [tenant.id],
    );

    const { rows: products } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "categoryId",
          name,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          addons
        FROM products
        WHERE "tenantId"=$1
      `,
      [tenant.id],
    );

    return publicJson(
      {
        tenant,
        categories,
        products,
      },
      60,
    );
  }

  /* =======================================================
     PUBLIC PRODUCT
  ======================================================= */

  if (
    segments[0] === "tenant" &&
    segments[2] === "product" &&
    segments.length === 4 &&
    method === "GET"
  ) {
    const slug = segments[1];

    const productId = segments[3];

    const { rows: tenantRows } = await db.query(
      `
        SELECT
          id,
          name,
          "primaryColor",
          "accentColor",
          slug,
          template
        FROM tenants
        WHERE slug=$1
      `,
      [slug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("tenant not found", 404);
    }

    const { rows: productRows } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "categoryId",
          name,
          description,
          images,
          price,
          "discountPrice",
          rating,
          badges,
          available,
          diet,
          "allowCakeMessage",
          variants,
          addons
        FROM products
        WHERE id=$1
        AND "tenantId"=$2
      `,
      [productId, tenant.id],
    );

    const product = productRows[0];

    if (!product) {
      return err("product not found", 404);
    }

    return publicJson(
      {
        product,

        tenant: {
          name: tenant.name,
          primaryColor: tenant.primaryColor,
          accentColor: tenant.accentColor,
          slug: tenant.slug,
          template: tenant.template,
        },
      },
      60,
    );
  }

  /* =======================================================
     CHECKOUT
  ======================================================= */

  if (path === "/checkout" && method === "POST") {
    const body = await request.json();

    const {
      tenantSlug,
      customer,
      mode,
      scheduledAt,
      occasion,
      cakeMessage,
      notes,
      items,
    } = body;

    if (
      !tenantSlug ||
      !customer?.phone ||
      !Array.isArray(items) ||
      !items.length
    ) {
      return err("missing required fields", 400);
    }

    if (mode === "dine-in" && !customer?.tableNumber) {
      return err("table number is required", 400);
    }

    const { rows: tenantRows } = await db.query(
      `
        SELECT
          id,
          name,
          "deliveryFee",
          "minOrder",
          "whatsappNumber"
        FROM tenants
        WHERE slug=$1
      `,
      [tenantSlug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("tenant not found", 404);
    }

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
      0,
    );

    const deliveryFee =
      mode === "delivery" ? Number(tenant.deliveryFee || 0) : 0;

    const total = subtotal + deliveryFee;

    if (mode === "delivery" && subtotal < Number(tenant.minOrder || 0)) {
      return err(`Minimum order is ₹${tenant.minOrder}`, 400);
    }

    const orderId = uuid();

    await db.query(
      `
        INSERT INTO orders (
          id,
          "tenantId",
          "tenantSlug",
          customer,
          mode,
          "scheduledAt",
          occasion,
          "cakeMessage",
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "createdAt"
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,
          $9,$10,$11,$12,$13,$14,$15
        )
      `,
      [
        orderId,
        tenant.id,
        tenantSlug,
        jsonValue(customer),
        mode,
        scheduledAt || null,
        occasion || null,
        cakeMessage || null,
        notes || null,
        jsonValue(items),
        subtotal,
        deliveryFee,
        total,
        "pending",
        new Date().toISOString(),
      ],
    );

    const lines = [];

    lines.push(`🎉 *New Order #${orderId.slice(0, 8).toUpperCase()}*`);

    lines.push("");

    lines.push(`👋 *Hi ${tenant.name}!*`);

    lines.push("");

    if (mode === "delivery") {
      lines.push(`📍 ${customer.address || "-"}`);

      lines.push(`🔗 ${customer.googleMapsUrl || "-"}`);
    }

    if (mode === "dine-in") {
      lines.push(`🪑 *Table Number:* ${customer.tableNumber || "-"}`);
    }

    const modeLabel =
      mode === "delivery"
        ? "Delivery"
        : mode === "dine-in"
          ? "Dine-in"
          : mode === "appointment"
            ? "Appointment"
            : "Pickup";

    const modeIcon =
      mode === "delivery" ? "🚚" : mode === "dine-in" ? "🍽️" : "🏪";

    lines.push(`${modeIcon} *Mode:* ${modeLabel}`);

    if (scheduledAt) {
      lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAt)}`);
    }

    if (occasion) {
      lines.push(`🎉 *Occasion:* ${occasion}`);
    }

    lines.push("");
    lines.push("🍽️ *Items:*");

    for (const item of items) {
      const options = [];

      if (item.variantLabel) {
        options.push(`📏 ${item.variantLabel}`);
      }

      if (Array.isArray(item.addons) && item.addons.length) {
        options.push(`➕ ${item.addons.map((addon) => addon.name).join(", ")}`);
      }

      lines.push(`🔹 *${item.qty} × ${item.name}*`);

      for (const option of options) {
        lines.push(`   ${option}`);
      }

      if (item.cakeMessage) {
        lines.push(`   💬 ${item.cakeMessage}`);
      }

      lines.push(
        `   💰 ₹${(
          Number(item.unitPrice || 0) * Number(item.qty || 0)
        ).toLocaleString("en-IN")}`,
      );
    }

    lines.push("");

    lines.push(`🧾 Subtotal: ₹${subtotal.toLocaleString("en-IN")}`);

    if (deliveryFee) {
      lines.push(`🚚 Delivery: ₹${deliveryFee.toLocaleString("en-IN")}`);
    }

    lines.push(`💰 *TOTAL: ₹${total.toLocaleString("en-IN")}*`);

    if (notes) {
      lines.push("");
      lines.push("📝 *Customer Notes*");
      lines.push(notes);
    }

    lines.push("");
    lines.push("✨ *Looking forward to it! Thank you!*");

    const message = lines.join("\n");

    const whatsappUrl =
      `https://wa.me/${tenant.whatsappNumber}` +
      `?text=${encodeURIComponent(message)}`;

    return json({
      orderId,
      whatsappUrl,
      message,
      total,
    });
  }

  /* =======================================================
    BOOKING / APPOINTMENT
 ======================================================= */

  if (path === "/booking" && method === "POST") {
    const body = await request.json();

    const {
      tenantSlug,
      customer,
      bookingType,
      scheduledAt,
      notes,
      occasion,
      service,
    } = body;

    /* -------------------------------------------------------
      VALIDATION
   ------------------------------------------------------- */

    if (!tenantSlug || !customer?.name || !customer?.phone || !scheduledAt) {
      return err("missing required booking fields", 400);
    }

    if (!/^\d{10}$/.test(String(customer.phone))) {
      return err("invalid phone number", 400);
    }

    /*
     * bookingType examples:
     *
     * table
     * spot
     * appointment
     * meal
     * scheduled_order
     */

    const allowedBookingTypes = [
      "table",
      "spot",
      "appointment",
      "meal",
      "scheduled_order",
    ];

    if (bookingType && !allowedBookingTypes.includes(bookingType)) {
      return err("invalid booking type", 400);
    }

    /* -------------------------------------------------------
      GET TENANT
   ------------------------------------------------------- */

    const { rows: tenantRows } = await db.query(
      `
       SELECT
         id,
         name,
         "whatsappNumber"
       FROM tenants
       WHERE slug=$1
     `,
      [tenantSlug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("tenant not found", 404);
    }

    if (!tenant.whatsappNumber) {
      return err("business WhatsApp number is not configured", 400);
    }

    /* -------------------------------------------------------
      NORMALIZE CUSTOMER
   ------------------------------------------------------- */

    const normalizedCustomer = {
      name: String(customer.name).trim(),
      phone: String(customer.phone).trim(),

      /*
       * Guest count is stored in customer JSON.
       */
      guests:
        customer.guests !== undefined && customer.guests !== null
          ? Number(customer.guests)
          : null,

      address: customer.address || "",
      tableNumber: customer.tableNumber || "",
      googleMapsUrl: customer.googleMapsUrl || "",
    };

    /* -------------------------------------------------------
      VALIDATE GUEST COUNT
   ------------------------------------------------------- */

    if (
      normalizedCustomer.guests !== null &&
      (!Number.isInteger(normalizedCustomer.guests) ||
        normalizedCustomer.guests < 1)
    ) {
      return err("guest count must be at least 1", 400);
    }

    /* -------------------------------------------------------
      BOOKING ID
   ------------------------------------------------------- */

    const bookingId = uuid();

    /*
     * Store the selected service as JSON.
     *
     * Example:
     *
     * {
     *   id: "...",
     *   name: "Hair Cut",
     *   price: 500
     * }
     */
    const bookingItems = service ? [service] : [];

    /*
     * Booking does not have an order total.
     *
     * If the selected service has a price, we can still
     * store that amount for reference.
     */
    const total = service ? Number(service.price || service.unitPrice || 0) : 0;

    /* -------------------------------------------------------
      CREATE BOOKING
   ------------------------------------------------------- */

    await db.query(
      `
       INSERT INTO orders (
         id,
         "tenantId",
         "tenantSlug",
         customer,
         mode,
         "scheduledAt",
         occasion,
         "cakeMessage",
         notes,
         items,
         subtotal,
         "deliveryFee",
         total,
         status,
         "createdAt"
       )
       VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,
         $9,$10,$11,$12,$13,$14,$15
       )
     `,
      [
        bookingId,
        tenant.id,
        tenantSlug,
        jsonValue(normalizedCustomer),

        /*
         * Keep booking separate from normal checkout.
         */
        "booking",

        scheduledAt,
        occasion || null,
        null,
        notes || null,

        jsonValue(bookingItems),

        total,
        0,
        total,

        "pending",

        new Date().toISOString(),
      ],
    );

    /* -------------------------------------------------------
      WHATSAPP MESSAGE
   ------------------------------------------------------- */

    const lines = [];

    lines.push(`📅 *New Booking #${bookingId.slice(0, 8).toUpperCase()}*`);

    lines.push("");

    lines.push(`👋 *Hi ${tenant.name}!*`);

    lines.push("");

    lines.push(`👤 *Customer:* ${normalizedCustomer.name}`);

    lines.push(`📱 *Phone:* ${normalizedCustomer.phone}`);

    /* -------------------------------------------------------
      BOOKING TYPE
   ------------------------------------------------------- */

    const bookingTypeMap = {
      table: {
        label: "Table Reservation",
        icon: "🪑",
      },

      spot: {
        label: "Spot Reservation",
        icon: "📍",
      },

      appointment: {
        label: "Appointment",
        icon: "💆",
      },

      meal: {
        label: "Meal Planning",
        icon: "🍱",
      },

      scheduled_order: {
        label: "Scheduled Order",
        icon: "🛵",
      },
    };

    const type = bookingTypeMap[bookingType] || bookingTypeMap.table;

    lines.push(`${type.icon} *Booking:* ${type.label}`);

    /* -------------------------------------------------------
      DATE / TIME
   ------------------------------------------------------- */

    lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAt)}`);

    /* -------------------------------------------------------
      GUESTS
   ------------------------------------------------------- */

    if (normalizedCustomer.guests !== null && normalizedCustomer.guests > 0) {
      lines.push(`👥 *Guests:* ${normalizedCustomer.guests}`);
    }

    /* -------------------------------------------------------
      TABLE NUMBER
   ------------------------------------------------------- */

    /*
     * Only include table number if the customer explicitly
     * supplied one.
     */
    if (normalizedCustomer.tableNumber) {
      lines.push(`🪑 *Table Number:* ${normalizedCustomer.tableNumber}`);
    }

    /* -------------------------------------------------------
      SERVICE
   ------------------------------------------------------- */

    if (service?.name) {
      lines.push("");

      lines.push("💆 *Selected Service*");

      lines.push(`🔹 *${service.name}*`);

      if (service.serviceType) {
        lines.push(`   👤 ${service.serviceType}`);
      }

      const servicePrice = Number(service.price || service.unitPrice || 0);

      if (servicePrice > 0) {
        lines.push(`   💰 ₹${servicePrice.toLocaleString("en-IN")}`);
      }
    }

    /* -------------------------------------------------------
      OCCASION
   ------------------------------------------------------- */

    if (occasion) {
      lines.push("");

      lines.push(`🎉 *Occasion:* ${occasion}`);
    }

    /* -------------------------------------------------------
      NOTES
   ------------------------------------------------------- */

    if (notes) {
      lines.push("");

      lines.push("📝 *Booking Notes*");

      lines.push(notes);
    }

    /* -------------------------------------------------------
      TOTAL
   ------------------------------------------------------- */

    if (total > 0) {
      lines.push("");

      lines.push(`💰 *Service Price: ₹${total.toLocaleString("en-IN")}*`);
    }

    /* -------------------------------------------------------
      CONFIRMATION
   ------------------------------------------------------- */

    lines.push("");

    if (bookingType === "table" || bookingType === "spot") {
      lines.push("🪑 *Please confirm the reservation availability.*");
    } else if (bookingType === "appointment") {
      lines.push("💆 *Please confirm the appointment availability.*");
    } else {
      lines.push("📅 *Please confirm the booking.*");
    }

    lines.push("");

    lines.push("✨ *Thank you!*");

    const message = lines.join("\n");

    /* -------------------------------------------------------
      WHATSAPP URL
   ------------------------------------------------------- */

    const whatsappUrl =
      `https://wa.me/${tenant.whatsappNumber}` +
      `?text=${encodeURIComponent(message)}`;

    /* -------------------------------------------------------
      RESPONSE
   ------------------------------------------------------- */

    return json({
      bookingId,

      /*
       * Keep orderId too if your frontend/common code
       * expects it.
       */
      orderId: bookingId,

      whatsappUrl,

      message,

      total,

      booking: true,
    });
  }

  /* =======================================================
     UPLOAD IMAGE
  ======================================================= */

  if (path === "/business/upload-image" && method === "POST") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    try {
      const formData = await request.formData();

      const file = formData.get("file");

      const storefrontId = formData.get("storefrontId");

      const type = formData.get("type");

      const folder = formData.get("folder");

      if (!(file instanceof File)) {
        return err("No image file provided", 400);
      }

      if (!storefrontId) {
        return err("Storefront ID is required", 400);
      }

      if (!type) {
        return err("Image type is required", 400);
      }

      if (!file.type.startsWith("image/")) {
        return err("Only image files are allowed", 400);
      }

      if (file.size > 5 * 1024 * 1024) {
        return err("Image must be smaller than 5MB", 400);
      }

      if (String(storefrontId) !== String(user.tenantId)) {
        return err("Unauthorized storefront", 403);
      }

      const bytes = await file.arrayBuffer();

      const buffer = Buffer.from(bytes);

      const result = await uploadImage({
        buffer,
        storefrontId,
        folder: folder || "general",
        type,
      });

      return json({
        success: true,
        ...result,
      });
    } catch (error) {
      console.error("Image upload error:", error);

      return err(error?.message || "Image upload failed", 500);
    }
  }

  /* =======================================================
     UPLOAD IMAGES
  ======================================================= */

  if (path === "/business/upload-images" && method === "POST") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    try {
      const formData = await request.formData();

      const files = formData.getAll("files");

      const storefrontId = formData.get("storefrontId");

      const type = formData.get("type");

      const folder = formData.get("folder");

      if (files.length > 5) {
        return err("Maximum 5 images can be uploaded at once", 400);
      }

      if (!files.length) {
        return err("No image files provided", 400);
      }

      if (!storefrontId) {
        return err("Storefront ID is required", 400);
      }

      if (!type) {
        return err("Image type is required", 400);
      }

      if (String(storefrontId) !== String(user.tenantId)) {
        return err("Unauthorized storefront", 403);
      }

      const uploadedImages = [];

      for (const file of files) {
        if (!(file instanceof File) || !file.type.startsWith("image/")) {
          return err("Only image files are allowed", 400);
        }

        if (file.size > 5 * 1024 * 1024) {
          return err("Each image must be smaller than 5MB", 400);
        }

        const bytes = await file.arrayBuffer();

        const buffer = Buffer.from(bytes);

        const result = await uploadImage({
          buffer,
          storefrontId,
          folder: folder || "general",
          type,
        });

        uploadedImages.push(result);
      }

      return json({
        success: true,
        count: uploadedImages.length,
        images: uploadedImages,
      });
    } catch (error) {
      console.error("Bulk image upload error:", error);

      return err(error?.message || "Image upload failed", 500);
    }
  }

  /* =======================================================
     DELETE IMAGE
  ======================================================= */

  if (path === "/business/delete-image" && method === "DELETE") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    try {
      const body = await request.json();

      const storefrontId = body.storefrontId;

      const images = Array.isArray(body.images)
        ? body.images
        : body.image
          ? [body.image]
          : [];

      if (!storefrontId) {
        return err("Storefront ID is required", 400);
      }

      if (!images.length) {
        return err("Cloudinary image URL is required", 400);
      }

      if (String(storefrontId) !== String(user.tenantId)) {
        return err("Unauthorized storefront", 403);
      }

      const results = [];

      for (const imageUrl of images) {
        if (!imageUrl || typeof imageUrl !== "string") {
          results.push({
            imageUrl,
            success: false,
            error: "Invalid Cloudinary image URL",
          });

          continue;
        }

        try {
          const result = await deleteImage(imageUrl);

          results.push({
            imageUrl,
            success: true,
            result,
          });
        } catch (error) {
          console.error("Cloudinary delete error:", error);

          results.push({
            imageUrl,
            success: false,
            error: error?.message || "Image deletion failed",
          });
        }
      }

      const failed = results.filter((item) => !item.success);

      return json({
        success: failed.length === 0,
        count: results.length,
        deleted: results.filter((item) => item.success).length,
        failed: failed.length,
        results,
      });
    } catch (error) {
      console.error("Image delete error:", error);

      return err(error?.message || "Image deletion failed", 500);
    }
  }

  /* =======================================================
     DELETE FOLDER
  ======================================================= */

  if (path === "/business/delete-folder" && method === "DELETE") {
    const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

    if (error) return error;

    try {
      const body = await request.json();

      const storefrontId = body.storefrontId;

      const folder = String(body.folder || "").trim();

      if (!storefrontId) {
        return err("Storefront ID is required", 400);
      }

      if (!folder) {
        return err("Cloudinary folder is required", 400);
      }

      if (String(storefrontId) !== String(user.tenantId)) {
        return err("Unauthorized storefront", 403);
      }

      /*
       * Only allow folders belonging
       * to the authenticated storefront.
       */

      const safeFolder = folder.replace(/^\/+/, "").replace(/\/+$/, "");

      if (safeFolder.includes("..")) {
        return err("Invalid Cloudinary folder", 400);
      }

      const prefix = [
        "indocia",
        process.env.NODE_ENV || "development",
        String(storefrontId),
        safeFolder,
      ]
        .join("/")
        .replace(/\/+/g, "/");

      const result = await deleteFolder(`${prefix}/`);

      return json({
        success: true,
        message: "Cloudinary folder deleted",
        result,
      });
    } catch (error) {
      console.error("Cloudinary folder deletion error:", error);

      return err(error?.message || "Failed to delete Cloudinary folder", 500);
    }
  }

  /* =======================================================
     NOT FOUND
  ======================================================= */

  return err(`Not found: ${method} ${path}`, 404);
}

/* =========================================================
   NEXT.JS ROUTE HANDLERS
========================================================= */

export async function GET(request, { params }) {
  const p = await params;

  return route(request, "GET", p?.path || []);
}

export async function POST(request, { params }) {
  const p = await params;

  return route(request, "POST", p?.path || []);
}

export async function PUT(request, { params }) {
  const p = await params;

  return route(request, "PUT", p?.path || []);
}

export async function DELETE(request, { params }) {
  const p = await params;

  return route(request, "DELETE", p?.path || []);
}
