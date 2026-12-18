export async function getOnboarding(db, tenantId) {
  const { rows } = await db.query(
    `SELECT "merchantId", state FROM tenant_cashfree_onboarding WHERE "tenantId" = $1`,
    [tenantId],
  );

  return rows[0] || null;
}

export async function findOnboardingByMerchant(db, merchantId) {
  const { rows } = await db.query(
    `SELECT "tenantId", "merchantId", state FROM tenant_cashfree_onboarding WHERE "merchantId" = $1`,
    [merchantId],
  );

  return rows[0] || null;
}

export async function saveOnboarding(db, tenantId, merchantId, state) {
  await db.query(
    `
      INSERT INTO tenant_cashfree_onboarding ("tenantId", "merchantId", state)
      VALUES ($1, $2, $3)
      ON CONFLICT ("tenantId") DO UPDATE
      SET state = EXCLUDED.state, "updatedAt" = now()
    `,
    [tenantId, merchantId, state],
  );
}
