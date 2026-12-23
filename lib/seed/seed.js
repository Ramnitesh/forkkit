import "dotenv/config";

if (process.env.ALLOW_DEMO_SEED !== "true") {
  // `deploy:prepare` runs the seed after migrations; it is a no-op unless enabled.
  if (process.argv.includes("--if-enabled")) {
    console.log("Demo seed skipped (ALLOW_DEMO_SEED is not true).");
    process.exit(0);
  }

  throw new Error(
    "Demo seed disabled. Set ALLOW_DEMO_SEED=true only for an approved non-production or disposable database.",
  );
}

import { getDb, ensureSchema } from "../core/mongodb.js";
import { v4 as uuid } from "uuid";
import { backfillProductSlugs, migrateProductSlugs } from "../catalog/product-slug.js";
import { withTransaction } from "../core/transaction.mjs";
import { demoTenants, createPlatformAdmin, insertDemoTenants } from "./seed-tenants.js";
import { insertDemoCatalog } from "./seed-catalog.js";
import { insertDemoRooms, insertDemoOwners } from "./seed-rooms-owners.js";
import { backfillHotelDemo, backfillRetailDemo } from "./seed-catalog-backfills.js";
import { seedShowcaseDemos, syncDemoWhatsapp } from "./seed-showcase.js";
import { SHOWCASE_DEMOS } from "./seed-showcase-data.js";
import {
  syncDemoPhones,
  activateDemoStorefronts,
  activateDemoBookings,
  ensureHotelDemoSubscription,
} from "./seed-account-backfills.js";

let seeding = null;
export async function seedIfEmpty() {
  if (seeding) return seeding;
  seeding = (async () => {
    const db = getDb();
    await ensureSchema();

    /* =========================================================
    ENSURE PLATFORM ADMIN EXISTS
    ========================================================= */

    const adminEmail = "admin@indocia.in";

    const { rows: existingAdmin } = await db.query(
      `
    SELECT id
    FROM users
    WHERE email = $1
    LIMIT 1
  `,
      [adminEmail],
    );

    /* =========================================================
   DEMO DATA SEED GUARD
========================================================= */

    const { rows: existingRows } = await db.query(
      "SELECT slug FROM tenants",
    );
    const existingSlugs = new Set(existingRows.map((row) => row.slug));

    const bakeryId = uuid();
    const cafeId = uuid();
    const retailId = uuid();
    const hotelId = uuid();

    const ids = { bakeryId, cafeId, retailId, hotelId };
    const tenants = demoTenants(ids);

    await withTransaction(db, async (client) => {
      const db = client;

      if (!existingAdmin.length) await createPlatformAdmin(db);

      const newTenantIds = await insertDemoTenants(db, tenants, existingSlugs);

      if (newTenantIds.size) {
        const created = { ...ids, newTenantIds };
        await insertDemoCatalog(db, created);
        await insertDemoRooms(db, created);
        await insertDemoOwners(db, created);
      }

      await backfillHotelDemo(db);
      await backfillRetailDemo(db);
      await seedShowcaseDemos(db);
      await syncDemoPhones(db);
      await syncDemoWhatsapp(db, [
        "royalbakery",
        "sunrisecafe",
        "modernmart",
        "grandstay",
        ...SHOWCASE_DEMOS.map((demo) => demo.slug),
      ]);
      await activateDemoStorefronts(db);
      await activateDemoBookings(db);
      await ensureHotelDemoSubscription(db);
    });

    await backfillProductSlugs(db);
    await migrateProductSlugs(db);

    return {
      seeded: true,
      tenants: [{ slug: "royalbakery" }, { slug: "sunrisecafe" }, { slug: "modernmart" }, { slug: "grandstay" }, ...SHOWCASE_DEMOS.map(({ slug }) => ({ slug }))],
    };
  })();

  try {
    return await seeding;
  } finally {
    seeding = null;
  }
}

/* =========================================================
   CLI SEED
========================================================= */

if (process.argv[1] && process.argv[1].endsWith("seed.js")) {
  seedIfEmpty()
    .then((result) => {
      console.log("🌱 SEED RESULT:", result);
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ SEED FAILED:", error);
      process.exit(1);
    });
}
