import { withTransaction } from "../core/transaction.mjs";

const INSERT_TENANT = `
  INSERT INTO tenants (
    id,
    slug,
    name,
    tagline,
    template,
    industry,
    "industrySetup",
    logo,
    banner,
    "primaryColor",
    "accentColor",
    "bgTint",
    "whatsappNumber",
    phone,
    email,
    address,
    location,
    "businessHours",
    "deliveryFee",
    "minOrder",
    "prepTimeMins",
    "socialLinks",
    "seoTitle",
    "seoDesc",
    "whatsappSettings"
  )
  VALUES (
    $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,
    $15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25
  )
`;

const INSERT_USER = `
  INSERT INTO users (
    id,
    "tenantId",
    email,
    "passwordHash",
    "loginPinHash",
    name,
    role,
    phone
  )
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
`;

export async function persistPhoneSignup({
  pool,
  tenantValues,
  userValues,
  createCatalog,
  seedResources,
}) {
  await withTransaction(pool, async (client) => {
    await client.query(INSERT_TENANT, tenantValues);

    if (createCatalog) {
      await createCatalog(client);
    }

    await seedResources(client);
    await client.query(INSERT_USER, userValues);
  });
}
