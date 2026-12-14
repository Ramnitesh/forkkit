import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { normalizePhone } from "@/lib/core/phone";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { listOutlets, getOutletAllowance, countOutlets } from "@/lib/business/outlets";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const OUTLET_SLUG_RE = /^[a-z0-9-]{0,40}$/;

/**
 * GET /api/business/outlets - list outlets for the tenant.
 * Returns an empty, plan-flagged payload when the module is unavailable.
 */
export async function GET(request) {
  const { user, error } = await requireModule(
    request,
    "multiOutlet",
    "outlets",
    "read",
  );

  if (error) return error;

  try {
    const db = getDb();

    const allowance = await getOutletAllowance(user.tenantId);

    if (!allowance.allowed) {
      return json({ hasOutlets: false, outlets: [], allowance });
    }

    const outlets = await listOutlets(user.tenantId);

    return json({ hasOutlets: true, outlets, allowance });
  } catch (e) {
    console.error("Outlets list error:", e);
    return err("Failed to load outlets", 500);
  }
}

/**
 * POST /api/business/outlets - create an outlet.
 *
 * Body: { name, slug?, address?, phone?, businessHours?, orderIndex? }
 * Plan limits: Business = 1 outlet, Growth = unlimited.
 */
export async function POST(request) {
  const { user, error } = await requireModule(
    request,
    "multiOutlet",
    "outlets",
    "create",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const allowance = await getOutletAllowance(user.tenantId);

    if (!allowance.allowed) {
      return err("Upgrade your plan to manage outlets", 403);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.outlet, body);
    if (invalid) return invalid;

    const name = String(body.name || "").trim();
    const phone = body.phone ? normalizePhone(body.phone) : null;

    if (!name) {
      return err("Outlet name is required", 400);
    }

    if (body.phone && !phone) {
      return err("Enter a valid outlet phone number", 400);
    }

    if (allowance.limit !== null) {
      const count = await countOutlets(user.tenantId);

      if (count >= allowance.limit) {
        return err(
          `Your plan allows ${allowance.limit} outlet${allowance.limit > 1 ? "s" : ""}. Upgrade to Growth for more.`,
          403,
        );
      }
    }

    let slug = String(body.slug || "")
      .trim()
      .toLowerCase();

    if (slug && !OUTLET_SLUG_RE.test(slug)) {
      return err(
        "Slug can only contain lowercase letters, numbers and dashes",
        400,
      );
    }

    if (!slug && name) {
      slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);
    }

    if (slug) {
      const { rows: clash } = await db.query(
        `
          SELECT 1 FROM outlets
          WHERE "tenantId" = $1 AND slug = $2
          LIMIT 1
        `,
        [user.tenantId, slug],
      );

      if (clash.length) {
        return err("An outlet with that slug already exists", 409);
      }
    }

    const id = uuid();

    const orderIndex = Math.max(0, Math.trunc(Number(body.orderIndex || 0)));

    await db.query(
      `
        INSERT INTO outlets (
          id,
          "tenantId",
          name,
          slug,
          address,
          phone,
          "businessHours",
          "isActive",
          "orderIndex",
          "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9)
      `,
      [
        id,
        user.tenantId,
        name,
        slug || null,
        String(body.address || "").trim() || null,
        phone,
        body.businessHours && typeof body.businessHours === "object"
          ? JSON.stringify(body.businessHours)
          : null,
        orderIndex,
        new Date().toISOString(),
      ],
    );

    return json(
      {
        success: true,
        outlet: { id, name, slug: slug || null },
      },
      201,
    );
  } catch (e) {
    console.error("Outlet create error:", e);
    return err("Failed to create outlet", 500);
  }
}
