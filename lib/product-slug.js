const MAX_SLUG_LENGTH = 120;

export function slugify(value, fallback = "product") {
  const cleaned = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]+/gu, " ")
    .trim();

  const slug = cleaned
    .split(/\s+/u)
    .join("-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

  return slug || fallback;
}

function shortText(value, limit = 48) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

export function variantText(value) {
  if (Array.isArray(value)) {
    return shortText(
      value
        .map((item) => {
          if (typeof item === "string") return item;

          const optionLabel = Array.isArray(item?.options)
            ? item.options
                .map((option) =>
                  typeof option === "string"
                    ? option
                    : option?.label || option?.name || option?.value || "",
                )
                .filter(Boolean)[0]
            : "";

          return [
            item?.name || item?.label || item?.title || item?.value || "",
            optionLabel,
          ]
            .filter(Boolean)
            .join(" ");
        })
        .filter(Boolean)
        .join(" "),
    );
  }

  if (value && typeof value === "object") {
    return shortText(
      Object.values(value)
        .map((item) => (typeof item === "string" ? item : ""))
        .filter(Boolean)
        .join(" "),
    );
  }

  return shortText(value);
}

function descriptionWords(value) {
  const words = shortText(value, 120).split(/\s+/u).filter(Boolean);
  return words.slice(0, 4).join(" ");
}

function priceToken(price, discountPrice) {
  const amount = Number(discountPrice ?? price);
  if (!Number.isFinite(amount)) return "0";
  return String(Math.max(0, Math.round(amount)));
}

function idToken(id) {
  const raw = String(id ?? "").replace(/[^a-zA-Z0-9]/g, "");
  return raw || Date.now().toString(36);
}

export function descriptiveSlug(name, options = {}) {
  const base = slugify(options.preferred || name);
  const price = priceToken(options.price, options.discountPrice);
  const variant = slugify(variantText(options.variant || options.variants), "standard");
  const description = slugify(descriptionWords(options.description), "details");

  return slugify([base, price, variant, description].join(" "));
}

export async function uniqueProductSlug(
  db,
  tenantId,
  name,
  options = {},
) {
  const candidate = descriptiveSlug(name, options);
  const params = [tenantId, candidate];
  let sql = `SELECT 1 FROM products WHERE "tenantId" = $1 AND slug = $2`;

  if (options.excludeId) {
    sql += ` AND id <> $3`;
    params.push(options.excludeId);
  }

  const { rows } = await db.query(`${sql} LIMIT 1`, params);

  if (!rows.length) return candidate;

  const tail = idToken(options.id || options.excludeId);
  const prefix = candidate.slice(
    0,
    Math.max(1, MAX_SLUG_LENGTH - tail.length - 1),
  );

  return `${prefix}-${tail}`.slice(0, MAX_SLUG_LENGTH);
}

export async function backfillProductSlugs(db) {
  const { rows } = await db.query(`
    SELECT
      id, "tenantId", name, description, price, "discountPrice", variants
    FROM products
    WHERE slug IS NULL OR TRIM(slug) = ''
  `);

  for (const product of rows) {
    const slug = await uniqueProductSlug(db, product.tenantId, product.name, {
      ...product,
      id: product.id,
      variant: product.variants,
    });

    await db.query(
      `
        UPDATE products
        SET slug = $1
        WHERE id = $2
          AND (slug IS NULL OR TRIM(slug) = '')
      `,
      [slug, product.id],
    );
  }
}

function normalizeSlugAliases(value) {
  const aliases = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? [value]
      : [];

  return [...new Set(aliases.map((item) => String(item).trim()).filter(Boolean))];
}

export async function rememberProductSlug(db, productId, slug) {
  const clean = String(slug ?? "").trim();
  if (!productId || !clean) return;

  const { rows } = await db.query(
    `SELECT "slugAliases" FROM products WHERE id=$1 LIMIT 1`,
    [productId],
  );

  const aliases = normalizeSlugAliases(rows[0]?.slugAliases);
  if (aliases.includes(clean)) return;
  aliases.push(clean);

  await db.query(
    `UPDATE products SET "slugAliases" = $2::jsonb WHERE id=$1`,
    [productId, JSON.stringify(aliases)],
  );
}

export async function migrateProductSlugs(db) {
  const { rows } = await db.query(`
    SELECT
      id, "tenantId", name, slug, description, price, "discountPrice",
      variants, "slugAliases"
    FROM products
    WHERE slug IS NOT NULL AND TRIM(slug) <> ''
  `);

  for (const product of rows) {
    const candidate = await uniqueProductSlug(db, product.tenantId, product.name, {
      ...product,
      id: product.id,
      excludeId: product.id,
      variant: product.variants,
    });

    if (candidate === product.slug) continue;

    const aliases = normalizeSlugAliases(product.slugAliases);
    if (!aliases.includes(product.slug)) aliases.push(product.slug);

    await db.query(
      `
        UPDATE products
        SET slug = $1, "slugAliases" = $2::jsonb
        WHERE id = $3 AND slug = $4
      `,
      [candidate, JSON.stringify(aliases), product.id, product.slug],
    );
  }
}

export function productRef(product) {
  return encodeURIComponent(
    String(product?.slug || product?.id || "").trim() || "product",
  );
}
