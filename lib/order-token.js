const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeBusinessDate(value) {
  const text = String(value || "").trim();

  if (!DATE_PATTERN.test(text)) {
    return new Date().toISOString().slice(0, 10);
  }

  const parsed = new Date(`${text}T00:00:00Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== text
  ) {
    return new Date().toISOString().slice(0, 10);
  }

  return text;
}

export function formatOrderToken(number) {
  const value = Math.max(1, Math.floor(Number(number) || 1));

  return `T-${String(value).padStart(2, "0")}`;
}

export async function nextOrderToken(db, tenantId, businessDate) {
  const date = normalizeBusinessDate(businessDate);
  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      INSERT INTO order_token_counters ("tenantId", date, "lastNumber", "updatedAt")
      VALUES ($1, $2, 1, $3)
      ON CONFLICT ("tenantId", date)
      DO UPDATE SET
        "lastNumber" = order_token_counters."lastNumber" + 1,
        "updatedAt" = $3
      RETURNING "lastNumber"
    `,
    [tenantId, date, now],
  );

  const tokenNumber = Number(rows[0]?.lastNumber || 1);

  return {
    token: formatOrderToken(tokenNumber),
    tokenNumber,
    tokenDate: date,
  };
}
