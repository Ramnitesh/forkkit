import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { ROOT_DOMAIN } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { PUBLIC_TENANT_SLUGS } from "@/lib/storefront/public-tenants";
import { seoEnabledSql } from "@/lib/storefront/seo-access.mjs";

export function storeOrigin(slug) {
  return `https://${slug}.${ROOT_DOMAIN}`;
}

export function canonicalProductUrl(row) {
  return `${storeOrigin(row.tenantSlug)}/product/${productRef(row)}`;
}

function firstImage(value) {
  if (Array.isArray(value)) {
    return value.find((item) => typeof item === "string" && item) || null;
  }

  return typeof value === "string" ? value || null : null;
}

function cleanDescription(value, fallback) {
  const text = String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return (text || fallback).slice(0, 160);
}

export async function getProductSeoRow(slug, ref) {
  if (!slug || !ref) return null;

  try {
    await ensureSchema();

    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT
          t.slug AS "tenantSlug",
          t.name AS "tenantName",
          t.tagline,
          t.logo,
          t.banner,
          p.id,
          p.slug,
          p.name,
          p.description,
          p.images,
          p.price,
          p."discountPrice",
          p.rating,
          p.available,
          p."stockQty",
          ${seoEnabledSql("t", "$3", "$4")} AS "seoEnabled"
        FROM tenants t
        JOIN products p ON p."tenantId" = t.id
        WHERE t.slug = $1
          AND (p.slug = $2 OR p.id = $2)
          AND COALESCE(t.status, 'active') <> 'suspended'
        ORDER BY (p.slug = $2) DESC
        LIMIT 1
      `,
      [slug, ref, PUBLIC_TENANT_SLUGS, new Date().toISOString()],
    );

    return rows[0] || null;
  } catch (error) {
    console.error("Product SEO query error:", error);
    return null;
  }
}

export function productSeoMetadata(row) {
  if (!row) {
    return {
      title: "Product not found | Indocia",
      robots: { index: false, follow: false },
    };
  }

  const url = canonicalProductUrl(row);
  const title = `${row.name} | ${row.tenantName} | Indocia`;

  const description = cleanDescription(
    row.description,
    `${row.name} available at ${row.tenantName}. View details and order on Indocia.`,
  );

  const image =
    firstImage(row.images) ||
    firstImage(row.banner) ||
    firstImage(row.logo);

  return {
    title,
    description,
    keywords: [
      row.name,
      `${row.name} online`,
      `${row.name} ${row.tenantName}`,
      `buy ${row.name} India`,
      row.tenantName,
      row.tagline,
      "Indocia",
    ].filter(Boolean),
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: `${row.tenantName} | Indocia`,
      locale: "en_IN",
      type: "website",
      images: image ? [{ url: image, alt: row.name }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : [],
    },
    robots: { index: row.seoEnabled === true, follow: true },
  };
}

export function productSeoJsonLd(row) {
  if (!row?.seoEnabled) return null;

  const url = canonicalProductUrl(row);
  const image =
    firstImage(row.images) || firstImage(row.banner) || firstImage(row.logo);
  const price = Number(row.discountPrice ?? row.price);
  const outOfStock = row.available === false || Number(row.stockQty) === 0;
  const rating = Number(row.rating);

  const product = {
    "@type": "Product",
    name: row.name,
    description: cleanDescription(
      row.description,
      `${row.name} from ${row.tenantName}.`,
    ),
    url,
    sku: row.id,
    image: image || undefined,
    brand: { "@type": "Brand", name: row.tenantName },
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: Number.isFinite(price) ? price : undefined,
      availability: outOfStock
        ? "https://schema.org/OutOfStock"
        : "https://schema.org/InStock",
      url,
      seller: { "@type": "Organization", name: row.tenantName },
    },
    ...(Number.isFinite(rating) && rating > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: rating,
            reviewCount: 1,
          },
        }
      : {}),
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      product,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: row.tenantName,
            item: storeOrigin(row.tenantSlug),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: row.name,
            item: url,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `Where can I buy ${row.name} online?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `${row.name} is available from ${row.tenantName} on Indocia. Open this page and order directly on WhatsApp.`,
            },
          },
          {
            "@type": "Question",
            name: `Is ${row.name} available at ${row.tenantName}?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `Yes. ${row.name} is listed on the ${row.tenantName} storefront powered by Indocia at ${storeOrigin(row.tenantSlug)}.`,
            },
          },
        ],
      },
    ],
  };
}
