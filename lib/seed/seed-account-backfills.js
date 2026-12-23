/*
 * Phone numbers, feature activations and the hotel subscription of the
 * demo businesses, applied on every run.
 * Used by lib/seed/seed.js.
 */
import { v4 as uuid } from "uuid";

// Keep each demo tenant's business number and owner login phone in sync.
// Owners log in with a phone OTP, so the owner's phone must equal the
// business number. The WhatsApp number is separate: every demo uses the
// Indocia support number (see syncDemoWhatsapp in seed-showcase.js). Runs even when tenants already exist so re-seeding
// updates numbers without duplicating rows.
export async function syncDemoPhones(db) {
  const demoPhones = {
    royalbakery: "8888888881",
    sunrisecafe: "8888888882",
    modernmart: "8888888889",
    grandstay: "8888888885",
  };

  for (const [slug, demoPhone] of Object.entries(demoPhones)) {
    const { rows: tenantRows } = await db.query(
      "SELECT id FROM tenants WHERE slug = $1 LIMIT 1",
      [slug],
    );

    const tenantId = tenantRows[0]?.id;
    if (!tenantId) continue;

    await db.query(
      `UPDATE tenants
       SET phone = $2
       WHERE id = $1`,
      [tenantId, demoPhone],
    );

    await db.query(
      `UPDATE users
       SET phone = $2
       WHERE "tenantId" = $1 AND role = 'owner'`,
      [tenantId, demoPhone],
    );
  }
}

/*
 * Activate storefrontPro for the two newly added industries so their
 * bespoke layouts render out of the box: modernmart (retail, Myntra-style)
 * and grandstay (hotel, Booking.com-style). Royal Bakery and Sunrise Cafe
 * stay on the classic layouts, so both variants (pro on / off) are
 * available to test side by side.
 */
export async function activateDemoStorefronts(db) {
  for (const slug of ["modernmart", "grandstay"]) {
    const { rows: proRows } = await db.query(
      "SELECT id FROM tenants WHERE slug = $1 LIMIT 1",
      [slug],
    );

    const proTenantId = proRows[0]?.id;

    if (!proTenantId) continue;

    /*
     * Repair as well as create. A previous demo run (or the owner
     * toggling the plan off in the dashboard) can leave a `deactivated`
     * row behind, and an insert-only guard would then keep the bespoke
     * layout hidden. Flip any existing row active, then create one only
     * when none exists.
     */
    await db.query(
      `UPDATE feature_activations
       SET status = 'active', "expiresAt" = NULL
       WHERE "tenantId" = $1 AND "featureKey" = $2`,
      [proTenantId, "storefrontPro"],
    );

    await db.query(
      `INSERT INTO feature_activations (id, "tenantId", "featureKey", status, "startedAt", "createdAt")
       SELECT $1, $2, $3, 'active', NOW()::text, NOW()::text
       WHERE NOT EXISTS (
         SELECT 1 FROM feature_activations fa
         WHERE fa."tenantId" = $2 AND fa."featureKey" = $3
       )`,
      [uuid(), proTenantId, "storefrontPro"],
    );
  }
}

/*
 * Bookings are their own feature, so the hotel demo needs it switched on for
 * its rooms to be bookable from the website. Re-activates a row that was
 * turned off, like the storefront activation above.
 */
export async function activateDemoBookings(db) {
  await db.query(
    `INSERT INTO feature_activations (id, "tenantId", "featureKey", status, "startedAt", "createdAt")
     SELECT $1, id, 'bookings', 'active', NOW()::text, NOW()::text
     FROM tenants WHERE slug = 'grandstay'
     ON CONFLICT ("tenantId", "featureKey")
     DO UPDATE SET status = 'active', "expiresAt" = NULL`,
    [uuid()],
  );
}

/*
 * GrandStay demo subscription, so the hotel demo also shows a tenant on a
 * paid Growth plan. It does not switch bookings on (activateDemoBookings
 * does). Created only when the tenant has no subscription for the plan, so
 * re-seeding never stacks duplicates.
 */
export async function ensureHotelDemoSubscription(db) {
  const { rows: planRows } = await db.query(
    "SELECT id FROM subscription_plans WHERE slug = 'growth' LIMIT 1",
  );

  const growthPlanId = planRows[0]?.id;

  const { rows: hotelTenantRows } = await db.query(
    "SELECT id FROM tenants WHERE slug = 'grandstay' LIMIT 1",
  );

  const hotelTenantId = hotelTenantRows[0]?.id;

  if (growthPlanId && hotelTenantId) {
    const { rows: existingSub } = await db.query(
      `SELECT id FROM subscriptions
       WHERE "tenantId" = $1 AND "planId" = $2
       LIMIT 1`,
      [hotelTenantId, growthPlanId],
    );

    if (!existingSub.length) {
      /*
       * ISO timestamps, not NOW()::text. The subscription reads order
       * by `createdAt` as text, and the app writes ISO strings - mixing
       * Postgres' "YYYY-MM-DD hh:mm:ss+TZ" format in makes the newer
       * (Growth) row sort *before* the older free one and lose.
       */
      const startedAt = new Date();

      const expiresAt = new Date(
        startedAt.getTime() + 365 * 24 * 60 * 60 * 1000,
      );

      await db.query(
        `INSERT INTO subscriptions (id, "tenantId", status, amount, "startedAt", "expiresAt", "autoRenew", "createdAt", "planId")
         VALUES ($1, $2, 'active', $3, $4, $5, false, $6, $7)`,
        [
          uuid(),
          hotelTenantId,
          1999,
          startedAt.toISOString(),
          expiresAt.toISOString(),
          startedAt.toISOString(),
          growthPlanId,
        ],
      );
    }
  }
}
