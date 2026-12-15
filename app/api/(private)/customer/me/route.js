import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, buildUpdate, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { normalizeAddresses } from "@/lib/core/addresses";
import { buildCustomerQrCode } from "@/lib/pos/customer-qr.mjs";
import { tenantHasFeature } from "@/lib/growth/feature-access";
import { CUSTOMER_QR_FEATURE_KEY } from "@/lib/business/modules";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/customer/me
 *
 * Returns the logged-in customer's profile, wallet balance, points and
 * membership tier. Token is the customer JWT from the OTP verify step.
 */
export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT
          c.id,
          c.phone,
          c.name,
          c.email,
          c."walletBalance",
          c.points,
          c."lifetimeSpend",
          c."membershipTierId",
          c.addresses,
          c."createdAt",
          t.name AS "tierName"
        FROM customers c
        LEFT JOIN membership_tiers t ON t.id = c."membershipTierId"
        WHERE c.id = $1
          AND c."tenantId" = $2
        LIMIT 1
      `,
      [customer.customerId, customer.tenantId],
    );

    const profile = rows[0];

    if (!profile) {
      return err("Customer not found", 404);
    }

    const qrEnabled = await tenantHasFeature(
      customer.tenantId,
      CUSTOMER_QR_FEATURE_KEY,
    );

    return json({
      customerQr: qrEnabled ? buildCustomerQrCode(profile.id) : null,
      customer: {
        ...profile,
        walletBalance: Number(profile.walletBalance || 0),
        points: Number(profile.points || 0),
        lifetimeSpend: Number(profile.lifetimeSpend || 0),
        addresses: normalizeAddresses(profile.addresses),
      },
    });
  } catch (e) {
    console.error("Customer profile error:", e);
    return err("Failed to load profile", 500);
  }
}

/**
 * PATCH /api/customer/me
 *
 * Updates the customer's own profile: name, email and saved addresses.
 */
export async function PATCH(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.customerAddresses, body);
    if (invalid) return invalid;

    /*
     * Sanitize before it reaches `buildUpdate`: the column is JSONB but an
     * untyped array would happily accept arbitrary depth and length from any
     * holder of a customer token, and the shape has to stay canonical for the
     * account screen and the checkout prefill that read it back.
     */
    if (Object.prototype.hasOwnProperty.call(body, "addresses")) {
      body.addresses = normalizeAddresses(body.addresses);
    }

    const { set, values } = buildUpdate(body, ["name", "email", "addresses"]);

    if (!set.length) {
      return err("Nothing to update", 400);
    }

    values.push(customer.customerId, customer.tenantId);

    const { rows } = await db.query(
      `
        UPDATE customers
        SET ${set.join(", ")}
        WHERE id = $${values.length - 1}
          AND "tenantId" = $${values.length}
        RETURNING
          id, phone, name, email, "walletBalance", points,
          "lifetimeSpend", "membershipTierId", addresses
      `,
      values,
    );

    const profile = rows[0];

    if (!profile) {
      return err("Customer not found", 404);
    }

    return json({
      customer: {
        ...profile,
        walletBalance: Number(profile.walletBalance || 0),
        points: Number(profile.points || 0),
        lifetimeSpend: Number(profile.lifetimeSpend || 0),
        addresses: normalizeAddresses(profile.addresses),
      },
    });
  } catch (e) {
    console.error("Customer profile update error:", e);
    return err("Failed to update profile", 500);
  }
}
