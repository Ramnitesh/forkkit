import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

import {
  buildMigrationPlan,
  computeChecksum,
  parseMigrationFilename,
  readMigrationFiles,
} from "../../../../lib/core/migration-runner.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

test("migration filenames and checksums are deterministic", () => {
  assert.deepEqual(
    parseMigrationFilename("0001_create-schema_migrations.up.sql"),
    {
      id: "0001_create_schema_migrations",
      filename: "0001_create-schema_migrations.up.sql",
    },
  );
  assert.equal(
    computeChecksum("SELECT 1;\n"),
    computeChecksum("SELECT 1;\n"),
  );
  assert.notEqual(computeChecksum("SELECT 1;\n"), computeChecksum("SELECT 2;\n"));
});

test("migration plan includes only unapplied migrations", () => {
  const migrations = [
    {
      id: "0001_create_schema_migrations",
      checksum: "a",
    },
    {
      id: "0002_add_feature",
      checksum: "b",
    },
  ];

  assert.deepEqual(
    buildMigrationPlan(migrations, [
      {
        id: "0001_create_schema_migrations",
        checksum: "a",
        status: "applied",
      },
    ]).map((migration) => migration.id),
    ["0002_add_feature"],
  );

  assert.throws(
    () =>
      buildMigrationPlan(migrations, [
        {
          id: "0001_create_schema_migrations",
          checksum: "changed",
          status: "applied",
        },
      ]),
    /checksum mismatch/,
  );
});

test("security migration artifacts are ordered and have down migrations", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.resolve(here, "../../../../migrations");
  const migrations = await readMigrationFiles(migrationsDir);

  assert.deepEqual(
    migrations.map((migration) => migration.id),
    [
      "0001_create_schema_migrations",
      "0002_create_platform_sessions",
      "0003_create_auth_rate_limits",
      "0004_add_traffic_event_referrer",
      "0005_create_error_events",
      "0006_fix_followup_and_visit_columns",
      "0007_create_tenant_seo_settings",
      "0008_create_tenant_whatsapp",
      "0009_loyalty_settings",
      "0010_tenant_cashfree",
      "0011_tenant_cashfree_onboarding",
      "0012_membership_usage_balance",
      "0013_membership_payments",
      "0014_staff_commission_rate",
      "0015_customer_outstanding",
      "0016_staff_commission_entries",
      "0017_biometric_attendance",
      "0018_gst_invoicing",
      "0019_invoice_payment_terms",
      "0020_manager_commission",
    ],
  );

  for (const migration of migrations) {
    assert.equal(typeof migration.downSql, "string");
  }
});

test("signup and auth entry routes do not run runtime schema bootstrap", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(here, "../../../..");
  const routes = [
    "app/api/(public)/signup/phone/route.js",
    "app/api/(public)/auth/otp/request/route.js",
    "app/api/(private)/platform/login/route.js",
    "app/api/(private)/platform/login/otp/route.js",
    "app/api/(public)/checkout/route.js",
    "app/api/(public)/booking/route.js",
    "app/api/(private)/business/login/route.js",
    "app/api/(private)/partner/login/route.js",
    "app/api/(public)/customer/auth/otp/request/route.js",
    "app/api/(public)/customer/auth/otp/verify/route.js",
    "app/api/(private)/business/dashboard/route.js",
    "app/api/(private)/business/customers/route.js",
    "app/api/(private)/business/customers/[id]/route.js",
    "app/api/(private)/business/customers/[id]/wallet/route.js",
    "app/api/(private)/business/inventory/route.js",
    "app/api/(private)/business/inventory/[id]/route.js",
    "app/api/(private)/business/orders/route.js",
    "app/api/(private)/business/orders/quote/route.js",
    "app/api/(private)/business/orders/[id]/route.js",
    "app/api/(private)/business/orders/[id]/events/route.js",
    "app/api/(private)/business/orders/[id]/invoice/route.js",
    "app/api/(private)/business/orders/[id]/payment-proof/route.js",
    "app/api/(private)/business/wallet/route.js",
    "app/api/(private)/business/wallet/adjust/route.js",
    "app/api/(private)/business/wallet/topup/[id]/route.js",
    "app/api/(private)/business/membership/route.js",
    "app/api/(private)/business/membership/usage/route.js",
    "app/api/(private)/business/resources/route.js",
    "app/api/(private)/business/resources/[id]/route.js",
    "app/api/(private)/business/resources/[id]/bookings/route.js",
    "app/api/(private)/business/resources/availability/route.js",
  ];

  for (const route of routes) {
    const source = fs.readFileSync(path.join(root, route), "utf8");
    assert.equal(
      source.includes("ensureSchema"),
      false,
      `${route} must not call runtime schema bootstrap`,
    );
  }
});
