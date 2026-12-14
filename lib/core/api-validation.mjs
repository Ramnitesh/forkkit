import { z } from "zod";

export function phoneRequestSchema(extraFields = {}) {
  return z.object({
    phone: z.string().min(1).max(32),
    ...extraFields,
  });
}

export async function parseJsonRequestData(request, schema) {
  let body;

  try {
    body = await request.json();
  } catch {
    return { ok: false, error: "Invalid request body" };
  }

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return { ok: false, error: "Invalid request body" };
  }

  return { ok: true, data: parsed.data };
}
