import { z } from "zod";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err, parseJsonRequest } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { partnerConfigured } from "@/lib/payments/cashfree-onboarding/partner-client";
import {
  refreshOnboarding,
  startOnboarding,
} from "@/lib/payments/cashfree-onboarding/service";
import { getOnboarding } from "@/lib/payments/cashfree-onboarding/store";

/*
 * Sign a business up for a Cashfree account through Indocia's partner
 * programme. Separate from the keys route next door: this only creates the
 * account and tracks its KYC; it never touches the business's payment keys.
 */

function siteOrigin() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000")
  );
}

const phoneDigits = (value) => String(value || "").replace(/\D/g, "").slice(-10);

/* What we would send Cashfree, offered to the owner to review and change. */
function suggestedDetails(tenant, user) {
  return {
    name: tenant.name || "",
    email: tenant.email || user.email || "",
    phone: phoneDigits(tenant.phone || user.phone),
    /*
     * Cashfree checks this is a real public website, so never a localhost
     * URL. Local testing can point CASHFREE_ONBOARDING_SITE_URL at any live
     * https site.
     */
    siteUrl:
      process.env.CASHFREE_ONBOARDING_SITE_URL ||
      `https://${String(tenant.slug || "").toLowerCase()}.indocia.in`,
  };
}

/* The owner's reviewed details. Optional: "Continue" after sign-up sends none. */
const detailsSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(120).optional(),
  phone: z.string().trim().regex(/^\d{10}$/).optional(),
  siteUrl: z.string().trim().url().max(200).startsWith("https://").optional(),
});

export async function GET(request) {
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);
  if (error) return error;

  if (!partnerConfigured()) return json({ available: false });

  await ensureSchema();

  const db = getDb();
  const row = await getOnboarding(db, user.tenantId);

  if (!row) {
    const { rows } = await db.query(
      `SELECT name, slug, email, phone FROM tenants WHERE id = $1`,
      [user.tenantId],
    );

    return json({
      available: true,
      state: "not_started",
      suggested: suggestedDetails(rows[0] || {}, user),
    });
  }

  let state = row.state;
  let detail = "";
  let refreshError = "";

  /* Ask Cashfree where it stands. Keep the last known state if it cannot be reached. */
  try {
    ({ state, detail } = await refreshOnboarding(db, user.tenantId, row.merchantId));
  } catch (e) {
    refreshError = e.message || "Could not read the status from Cashfree.";
  }

  return json({ available: true, state, detail, refreshError });
}

export async function POST(request) {
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);
  if (error) return error;

  if (!partnerConfigured()) {
    return err("Cashfree sign-up is not available yet.", 503);
  }

  const parsed = await parseJsonRequest(request, detailsSchema);
  if (parsed.error) return parsed.error;

  await ensureSchema();

  const db = getDb();
  const existing = await getOnboarding(db, user.tenantId);

  let business = null;

  /* The account is created once, from the details the owner confirmed. */
  if (!existing) {
    const { name, email, phone, siteUrl } = parsed.data;

    if (!name || !email || !phone || !siteUrl) {
      return err(
        "Confirm your business name, email, a 10-digit phone number and website to continue.",
        400,
      );
    }

    business = { name, email, phone, siteUrl };
  }

  const origin = siteOrigin();

  try {
    const result = await startOnboarding(db, {
      tenantId: user.tenantId,
      business,
      returnUrl: `${origin}/business/settings`,
    });

    return json(result);
  } catch (e) {
    return err(e.message || "Could not start Cashfree sign-up.", 502);
  }
}
