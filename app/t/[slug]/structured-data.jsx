function getBusinessType(template) {
  switch (String(template || "").toLowerCase()) {
    case "restaurant":
    case "cafe":
    case "cloud_kitchen":
      return "Restaurant";

    case "bakery":
    case "home_baker":
      return "Bakery";

    case "salon":
      return "BeautySalon";

    case "spa":
      return "DaySpa";

    case "boutique":
      return "ClothingStore";

    case "florist":
      return "Florist";

    default:
      return "LocalBusiness";
  }
}

function cleanUrl(value) {
  if (!value) return undefined;

  try {
    return new URL(value).toString();
  } catch {
    return undefined;
  }
}

function buildOpeningHours(businessHours) {
  if (!businessHours || typeof businessHours !== "object") {
    return undefined;
  }

  const dayMap = {
    monday: "Monday",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday",
  };

  const result = [];

  for (const [key, day] of Object.entries(dayMap)) {
    const hours = businessHours[key];

    if (!hours) continue;

    // Support common formats:
    // { open: "09:00", close: "21:00" }
    // { opening: "09:00", closing: "21:00" }
    // { start: "09:00", end: "21:00" }

    const open = hours.open || hours.opening || hours.start;

    const close = hours.close || hours.closing || hours.end;

    if (!open || !close) continue;

    result.push({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: day,
      opens: open,
      closes: close,
    });
  }

  return result.length ? result : undefined;
}

export default function TenantStructuredData({ tenant, url }) {
  if (!tenant?.name) {
    return null;
  }

  const businessType = getBusinessType(tenant.template);

  const businessUrl = cleanUrl(url);

  const logo = cleanUrl(tenant.logo);

  const image = cleanUrl(tenant.banner || tenant.logo);

  const sameAs = [];

  if (tenant.socialLinks && typeof tenant.socialLinks === "object") {
    for (const value of Object.values(tenant.socialLinks)) {
      const socialUrl = cleanUrl(value);

      if (socialUrl) {
        sameAs.push(socialUrl);
      }
    }
  }

  const structuredData = {
    "@context": "https://schema.org",
    "@type": businessType,

    name: tenant.name,

    ...(tenant.tagline
      ? {
          description: tenant.tagline,
        }
      : {}),

    ...(businessUrl
      ? {
          url: businessUrl,
        }
      : {}),

    ...(logo
      ? {
          logo,
        }
      : {}),

    ...(image
      ? {
          image,
        }
      : {}),

    ...(tenant.phone
      ? {
          telephone: tenant.phone,
        }
      : {}),

    ...(tenant.email
      ? {
          email: tenant.email,
        }
      : {}),

    ...(tenant.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: tenant.address,
          },
        }
      : {}),

    ...(sameAs.length
      ? {
          sameAs,
        }
      : {}),

    ...(buildOpeningHours(tenant.businessHours)
      ? {
          openingHoursSpecification: buildOpeningHours(tenant.businessHours),
        }
      : {}),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(structuredData),
      }}
    />
  );
}
