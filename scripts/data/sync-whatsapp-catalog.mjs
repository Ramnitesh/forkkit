#!/usr/bin/env node
/*
 * Upserts Indocia's customer WhatsApp templates into the hexatech-platform
 * catalog. Run by an operator after changing lib/messaging/whatsapp-business/
 * catalog.js: node scripts/data/sync-whatsapp-catalog.mjs
 * Unchanged templates are a no-op; changed text becomes a new version that
 * Meta must re-approve.
 */
import "dotenv/config";
import { createWhatsAppClient } from "@hexatech-dev/shared/whatsapp";

import { CATALOG_TEMPLATES } from "../../lib/messaging/whatsapp-business/catalog.js";

const { HEXATECH_PLATFORM_URL: baseUrl, HEXATECH_PLATFORM_API_KEY: apiKey } = process.env;

if (!baseUrl || !apiKey) {
  console.error("Set HEXATECH_PLATFORM_URL and HEXATECH_PLATFORM_API_KEY.");
  process.exit(1);
}

const client = createWhatsAppClient({ baseUrl, apiKey });
let failed = false;

for (const template of CATALOG_TEMPLATES) {
  const result = await client.templates.upsertCatalog(template);
  const label = `${template.name} (${template.language})`;

  if (result.ok) {
    console.log(`${label}: ${result.data.created ? "created/new version" : "unchanged"}`);
  } else {
    failed = true;
    console.error(`${label}: ${result.code} - ${result.error}`);
  }
}

process.exit(failed ? 1 : 0);
