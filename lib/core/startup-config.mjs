/*
 * Production settings check, run once at server startup. Without a database the
 * app cannot work, so that is fatal. A half-configured integration only warns:
 * the rest of the app still works.
 */
const INTEGRATIONS = {
  "Cashfree payments": ["CASHFREE_CLIENT_ID", "CASHFREE_CLIENT_SECRET"],
  "Web push": ["WEB_PUSH_PUBLIC_KEY", "WEB_PUSH_PRIVATE_KEY", "WEB_PUSH_SUBJECT"],
  "Cloudinary media": ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
};

export function checkStartupConfig(env = process.env) {
  const has = (name) => Boolean(env[name]?.trim());

  if (!has("DATABASE_URL") && !has("POSTGRES_URL")) {
    throw new Error("DATABASE_URL or POSTGRES_URL is required in production");
  }

  const warnings = [];
  for (const [label, names] of Object.entries(INTEGRATIONS)) {
    const missing = names.filter((name) => !has(name));
    if (missing.length && missing.length < names.length) {
      warnings.push(`${label} is partly configured; missing ${missing.join(", ")}`);
    }
  }
  return warnings;
}
