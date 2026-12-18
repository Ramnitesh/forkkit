import { z } from "zod";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err, parseJsonRequest } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { secretBoxConfigured } from "@/lib/core/secret-box.mjs";
import { verifyCashfreeCredentials } from "@/lib/payments/cashfree";
import {
  CASHFREE_ENVIRONMENTS,
  getTenantCashfreeSummary,
  removeTenantCashfree,
  saveTenantCashfree,
} from "@/lib/payments/tenant-cashfree";

/*
 * Connect, check or remove the business's own Cashfree account. Owner and
 * manager only. The secret is verified with Cashfree, encrypted and stored;
 * no response ever contains it.
 */

const connectSchema = z.object({
  appId: z.string().trim().min(6).max(120),
  secret: z.string().trim().min(6).max(300),
  environment: z.enum(CASHFREE_ENVIRONMENTS),
});

export async function GET(request) {
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);
  if (error) return error;

  await ensureSchema();

  return json({
    ...(await getTenantCashfreeSummary(getDb(), user.tenantId)),
    encryptionReady: secretBoxConfigured(),
  });
}

export async function PUT(request) {
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);
  if (error) return error;

  const parsed = await parseJsonRequest(request, connectSchema);
  if (parsed.error) return parsed.error;

  if (!secretBoxConfigured()) {
    return err("Saving payment keys is not set up on this server yet.", 503);
  }

  const { appId, secret, environment } = parsed.data;

  /* Cashfree keys are tied to one environment; catch the common mix-up. */
  if (environment === "production" && secret.includes("_test_")) {
    return err("These are test keys. Choose the Sandbox environment.", 400);
  }

  if (environment === "sandbox" && secret.includes("_prod_")) {
    return err("These are live keys. Choose the Production environment.", 400);
  }

  const check = await verifyCashfreeCredentials({
    clientId: appId,
    clientSecret: secret,
    environment,
  });

  if (!check.ok) return err(check.error, 400);

  await ensureSchema();

  const db = getDb();

  await saveTenantCashfree(db, user.tenantId, { appId, secret, environment });

  return json({ ...(await getTenantCashfreeSummary(db, user.tenantId)) });
}

export async function DELETE(request) {
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);
  if (error) return error;

  await ensureSchema();

  await removeTenantCashfree(getDb(), user.tenantId);

  return json({ connected: false });
}
