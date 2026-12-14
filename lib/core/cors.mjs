export function parseCorsOrigins(value) {
  if (typeof value !== "string") return [];

  return [
    ...new Set(
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin && origin !== "*")
        .map((origin) => origin.replace(/\/+$/, "")),
    ),
  ];
}

export function isCorsOriginAllowed(origin, value) {
  if (typeof origin !== "string" || !origin) return false;

  const normalized = origin.trim().replace(/\/+$/, "");
  return parseCorsOrigins(value).includes(normalized);
}
