import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { isPlatformToken, verifyToken } from "@/lib/auth/auth";
import {
  getPlatformSessionToken,
  isPlatformSessionActive,
} from "@/lib/platform/platform-session.mjs";
import { createStarterCatalog } from "@/lib/catalog/catalog";
import { seedDefaultAccommodationResources } from "@/lib/bookings/accommodation-resources";
import { seedDefaultAccommodationMenu } from "@/lib/bookings/accommodation-catalog";
import { ALLOWED_TEMPLATES, buildStarter } from "@/lib/storefront/templates";
import { requirePlatformAdmin as requirePlatformAdminUser } from "@/lib/platform/platformAuth";
import { logPlatformAction, PLATFORM_AUDIT_ACTIONS } from "@/lib/platform/platform-audit";
import {
  CUSTOM_INDUSTRY_SLUG,
  carryOverIndustrySetup,
  getIndustryTemplate,
  isKnownIndustry,
  sanitizeIndustrySetup,
} from "@/lib/business/industry-setup";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { refuseBody } from "@/api/_lib/helpers";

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
    "medical-shop": "Your neighbourhood health and wellness store",
    retail: "Everyday essentials, curated with care",
    "gift-shop": "Perfect gifts for every occasion",
    "home-decor": "Beautiful spaces, thoughtful decor",
    stationery: "All your stationery needs in one place",
    salon: "Look good. Feel even better.",
    spa: "Relax. Rejuvenate. Refresh.",
    "pet-grooming": "Pampering your furry friends",
    pet_grooming: "Pampering your furry friends",
    clinic: "Caring for your health, one appointment at a time",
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

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

async function requirePlatformAdmin(request, permission = "stores") {
  const token = getPlatformSessionToken(request);
  const payload = verifyToken(token);

  if (!payload?.userId || !isPlatformToken(payload)) {
    return { response: json({ error: "unauthorized" }, 401) };
  }

  const db = getDb();
  if (!(await isPlatformSessionActive(db, payload))) {
    return { response: json({ error: "unauthorized" }, 401) };
  }

  const result = await db.query(
    `
      SELECT id, "tenantId", role, "platformPermissions", "isActive"
      FROM users
      WHERE id = $1
      LIMIT 1
    `,
    [payload.userId],
  );

  const auth = requirePlatformAdminUser(result.rows[0], permission);

  if (!auth.ok) {
    return { response: json({ error: auth.error }, auth.status) };
  }

  return { db, user: auth.user };
}

/**
 * Change the business type of a store.
 *
 * Accepts `{ industry, setup, replaceCatalog }` - the same shape the signup
 * flow uses - and keeps the legacy `{ template }` shape working for older
 * clients. Writes the industry, the industry answers, the storefront theme
 * and clears the storefront override when the industry changes.
 */
export async function PUT(request, { params }) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (auth.response) {
      return auth.response;
    }

    const resolvedParams = await params;
    const tenantId = resolvedParams?.tenantId;
    const body = await request.json();
    const invalid = refuseBody(privateBodies.storeType, body);
    if (invalid) return invalid;

    const requestedIndustry = String(body?.industry || "")
      .trim()
      .toLowerCase();

    const requestedTemplate = String(body?.template || "")
      .trim()
      .toLowerCase();

    const replaceCatalog = body?.replaceCatalog === true;

    const tenantResult = await auth.db.query(
      `
        SELECT
          id,
          slug,
          name,
          template,
          industry,
          "industrySetup",
          "storefrontSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [tenantId],
    );

    const tenant = tenantResult.rows[0];

    if (!tenant) {
      return json({ error: "Tenant not found" }, 404);
    }

    /*
     * Two shapes are accepted:
     *
     *   1. `industry` - the shape the signup flow uses. The industry decides
     *      the template, the answers and the storefront theme, exactly like
     *      it does for a self-serve signup.
     *   2. `template` - the legacy shape, kept so older clients keep
     *      working. It only changes the layout; the industry (and therefore
     *      the industry layout of the storefront) is left untouched.
     */
    let template = "";
    let industry = tenant.industry || null;
    let industrySetup = tenant.industrySetup || {};
    let industryChanged = false;

    if (requestedIndustry) {
      if (!isKnownIndustry(requestedIndustry)) {
        return json({ error: "Invalid industry" }, 400);
      }

      industry = requestedIndustry;
      template = getIndustryTemplate(requestedIndustry);

      const clientSetup =
        body?.setup && typeof body.setup === "object" ? body.setup : {};

      /*
       * The industry defaults fill the gaps, the answers the store already
       * has carry over, and what the admin submitted wins over both.
       */
      industrySetup = sanitizeIndustrySetup(requestedIndustry, {
        ...carryOverIndustrySetup(tenant.industrySetup, requestedIndustry),
        ...clientSetup,
      });

      /*
       * The "Other" industry stores the admin's own words as the business
       * type - without it the store would have no label at all.
       */
      if (industry === CUSTOM_INDUSTRY_SLUG) {
        const businessType = String(industrySetup.businessType || "").trim();

        if (businessType.length < 2) {
          return json({ error: "Please enter a business type" }, 400);
        }
      }

      industryChanged = industry !== (tenant.industry || null);
    } else {
      if (!ALLOWED_TEMPLATES.includes(requestedTemplate) || !buildStarter(requestedTemplate)) {
        return json({ error: "Invalid business type" }, 400);
      }

      template = requestedTemplate;
    }

    const themeCfg = buildStarter(template);
    const theme = {
      banner: themeCfg.theme.banner,
      primaryColor: themeCfg.theme.primaryColor,
      accentColor: themeCfg.theme.accentColor,
      bgTint: themeCfg.theme.bgTint,
    };

    /*
     * `storefrontSettings` holds the business' own product-label override
     * (visibility + custom option names). A business type change resets it
     * to the new type's signup defaults - industry *or* template change,
     * since the template decides the label kind for legacy stores without
     * an industry. See lib/storefront/storefront-settings.js.
     */
    const typeChanged =
      industryChanged || template !== String(tenant.template || "");

    const storefrontSettings = typeChanged ? null : tenant.storefrontSettings ?? null;

    const updateTenant = async (client) => {
      const updates = [
        template,
        industry,
        JSON.stringify(industrySetup || {}),
        theme.banner,
        theme.primaryColor,
        theme.accentColor,
        theme.bgTint,
        storefrontSettings === null || storefrontSettings === undefined
          ? null
          : JSON.stringify(storefrontSettings),
      ];

      let taglineClause = "";
      if (industryChanged) {
        /*
         * The tagline value is appended after the other updates, so its
         * placeholder must come from the current length. Hard-coding $10
         * left parameter $9 declared but unused whenever a tagline was set,
         * and Postgres could not infer its type.
         */
        const taglineParam = updates.length + 1;
        taglineClause = `, tagline = COALESCE(NULLIF(trim(tagline), ''), $${taglineParam})`;
        updates.push(getDefaultTagline(industry, template, tenant.name));
      }

      const result = await client.query(
        `
          UPDATE tenants
          SET template = $1,
              industry = $2,
              "industrySetup" = $3::jsonb,
              banner = $4,
              "primaryColor" = $5,
              "accentColor" = $6,
              "bgTint" = $7,
              "storefrontSettings" = $8::jsonb${taglineClause}
          WHERE id = $${updates.length + 1}
          RETURNING id, slug, name, template, industry, "industrySetup", banner, "primaryColor", "accentColor", "bgTint", "storefrontSettings", tagline
        `,
        [...updates, tenantId],
      );

      return result.rows[0];
    };

    let updatedTenant;

    if (!replaceCatalog) {
      updatedTenant = await updateTenant(auth.db);

      /*
       * A business that becomes a hotel / guest house should see the same
       * starter room types as a newly signed-up property. The helper is a
       * no-op when the business already has resources.
       */
      if (typeChanged) {
        await seedDefaultAccommodationResources(auth.db, tenantId, {
          template,
          industry,
        });

        /*
         * Switching an existing business to a hotel / guest house also
         * adds the starter restaurant menu. The helper is idempotent and
         * leaves any products the business already has untouched.
         */
        await seedDefaultAccommodationMenu(auth.db, tenantId, {
          template,
          industry,
        });
      }
    } else {
      const client = await auth.db.connect();

      try {
        await client.query("BEGIN");

        await client.query(`DELETE FROM products WHERE "tenantId" = $1`, [
          tenantId,
        ]);
        await client.query(`DELETE FROM categories WHERE "tenantId" = $1`, [
          tenantId,
        ]);

        await createStarterCatalog(client, tenantId, template, {
          generic: industry === CUSTOM_INDUSTRY_SLUG,
        });

        if (typeChanged) {
          await seedDefaultAccommodationResources(client, tenantId, {
            template,
            industry,
          });
        }

        updatedTenant = await updateTenant(client);

        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.tenant_business_type,
      user: auth.user,
      targetType: "tenant",
      targetId: tenantId,
      targetLabel: tenant.name,
      summary: `Business type changed from ${tenant.template} to ${template}`,
      detail: {
        previousIndustry: tenant.industry || null,
        industry,
        previousTemplate: tenant.template,
        template,
        catalogReplaced: replaceCatalog,
      },
    });

    return json({
      success: true,
      tenant: updatedTenant,
      catalogReplaced: replaceCatalog,
    });
  } catch (error) {
    console.error("Business type change error:", error);

    return json(
      { error: error?.message || "Unable to change business type" },
      500,
    );
  }
}
