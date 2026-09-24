import { v4 as uuid } from "uuid";

import { verifyLoginOtp } from "@/lib/phone-auth";
import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { signCustomerToken } from "@/api/_lib/customer-auth";

/**
 * POST /api/customer/auth/otp/verify
 *
 * Verifies the Supabase phone OTP and returns an Indocia customer JWT
 * plus the profile. The customer row is auto-created on first login —
 * storefront login never requires a separate signup step.
 *
 * Body: { phone: "10-digit", code: "123456", tenantSlug: "store-slug" }
 */
export async function POST(request) {
  try {
    const { phone, code, tenantSlug } = await request.json();

    const cleanPhone = String(phone || "").replace(/\D/g, "");

    if (!cleanPhone || cleanPhone.length !== 10) {
      return err("Please enter a valid 10-digit mobile number", 400);
    }

    if (!code || !tenantSlug) {
      return err("OTP code and tenantSlug are required", 400);
    }

    await ensureSchema();

    const db = getDb();

    const { rows: tenantRows } = await db.query(
      `
        SELECT id, slug, name, logo
        FROM tenants
        WHERE slug = $1
        LIMIT 1
      `,
      [tenantSlug],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Store not found", 404);
    }

    /*
     * Throws on invalid/expired OTP (handled by the shared helper).
     */
    await verifyLoginOtp(cleanPhone, code);

    /*
     * Find or create the customer for this tenant + phone.
     */
    let customer;

    const { rows: existingRows } = await db.query(
      `
        SELECT id, "tenantId", phone, name, email, "walletBalance",
               points, "membershipTierId", addresses
        FROM customers
        WHERE "tenantId" = $1 AND phone = $2
        LIMIT 1
      `,
      [tenant.id, cleanPhone],
    );

    if (existingRows.length) {
      customer = existingRows[0];
    } else {
      const customerId = uuid();

      const { rows: insertedRows } = await db.query(
        `
          INSERT INTO customers (
            id,
            "tenantId",
            phone,
            "createdAt"
          )
          VALUES ($1, $2, $3, $4)
          RETURNING id, "tenantId", phone, name, email, "walletBalance",
                    points, "membershipTierId", addresses
        `,
        [customerId, tenant.id, cleanPhone, new Date().toISOString()],
      );

      customer = insertedRows[0];
    }

    const token = signCustomerToken(customer, tenant);

    return json({
      accessToken: token,
      customer: {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        email: customer.email,
        walletBalance: Number(customer.walletBalance || 0),
        points: Number(customer.points || 0),
        membershipTierId: customer.membershipTierId || null,
        addresses: customer.addresses || [],
      },
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        logo: tenant.logo,
      },
    });
  } catch (error) {
    return err(error?.message || "Invalid OTP", 401);
  }
}
