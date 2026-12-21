import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { isPlatformToken, verifyToken } from "@/lib/auth/auth";
import { getPlatformSessionToken, isPlatformSessionActive } from "@/lib/platform/platform-session.mjs";
import { requirePlatformAdmin as requirePlatformAdminUser } from "@/lib/platform/platformAuth";
import { getPlatformActionPermissions } from "@/lib/platform/platform-action-permissions.mjs";
import { json } from "@/api/_lib/platform/shared";
import { teamGet, teamPost, teamPut } from "@/api/_lib/platform/team";
import { overviewGet } from "@/api/_lib/platform/overview";
import { storesGet, storesPut, storesDelete } from "@/api/_lib/platform/stores";
import { usersGet, usersPost, usersPut, usersDelete } from "@/api/_lib/platform/users";
import { featuresGet, featuresPut } from "@/api/_lib/platform/features";
import { plansGet, plansPost, plansPut, plansDelete } from "@/api/_lib/platform/plans";
import { couponsGet, couponsPost } from "@/api/_lib/platform/coupons";
import { partnersGet, partnersPost, partnersPut } from "@/api/_lib/platform/partners";
import { analyticsGet, analyticsPost } from "@/api/_lib/platform/analytics";
import { messagingGet, messagingPost } from "@/api/_lib/platform/messaging";
import { bulkDataGet, bulkDataPost } from "@/api/_lib/platform/bulk-data";
import { cashfreeOnboardingGet } from "@/api/_lib/platform/cashfree-onboarding";
import { profilePost } from "@/api/_lib/platform/profile";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { refuseBody } from "@/api/_lib/helpers";

/* Each action lives in app/api/_lib/platform; the first module that knows it answers. */
const GET_HANDLERS = [
  overviewGet,
  storesGet,
  usersGet,
  teamGet,
  featuresGet,
  plansGet,
  couponsGet,
  partnersGet,
  analyticsGet,
  messagingGet,
  bulkDataGet,
  cashfreeOnboardingGet,
];
const POST_HANDLERS = [
  profilePost,
  usersPost,
  teamPost,
  plansPost,
  couponsPost,
  partnersPost,
  analyticsPost,
  messagingPost,
  bulkDataPost,
];
const PUT_HANDLERS = [storesPut, usersPut, teamPut, featuresPut, plansPut, partnersPut];
const DELETE_HANDLERS = [storesDelete, usersDelete, plansDelete];

async function firstResponse(handlers, context) {
  for (const handle of handlers) {
    const response = await handle(context);

    if (response) return response;
  }
}

/* =========================================================
   GET AUTHENTICATED USER
========================================================= */

async function getAuthenticatedUser(request) {
  try {
    const token = getPlatformSessionToken(request);

    if (!token) {
      console.error("PLATFORM AUTH: Token not found");
      return null;
    }

    const payload = verifyToken(token);

    if (!payload?.userId || !isPlatformToken(payload)) {
      console.error("PLATFORM AUTH: Invalid token payload");
      return null;
    }

    const db = getDb();
    if (!(await isPlatformSessionActive(db, payload))) {
      console.error("PLATFORM AUTH: Session revoked or missing");
      return null;
    }

    const result = await db.query(
      `
        SELECT
          id,
          "tenantId",
          email,
          name,
          phone,
          role,
          "platformPermissions",
          "isActive",
          ("loginPinHash" IS NOT NULL) AS "hasLoginPin"
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [payload.userId],
    );

    const user = result.rows[0] || null;

    if (!user) {
      console.error("PLATFORM AUTH: User not found:", payload.userId);

      return null;
    }

    return user;
  } catch (error) {
    console.error("PLATFORM AUTH ERROR:", error);

    return null;
  }
}

/* =========================================================
   REQUIRE PLATFORM ADMIN
========================================================= */

async function requirePlatformAdmin(request) {
  const user = await getAuthenticatedUser(request);

  const result = requirePlatformAdminUser(user);

  if (!result.ok) {
    return {
      ok: false,
      response: json({ error: result.error }, result.status),
    };
  }

  return {
    ok: true,
    user: result.user,
  };
}

function authorizePlatformAction(user, action) {
  const permissions = getPlatformActionPermissions(action);

  if (permissions === undefined) {
    return json(
      { error: "Platform action is not configured for access control." },
      403,
    );
  }

  const authorization = requirePlatformAdminUser(user, permissions);

  return authorization.ok
    ? null
    : json({ error: authorization.error }, authorization.status);
}

/* =========================================================
   GET
========================================================= */

export async function GET(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const url = new URL(request.url);

    const action = url.searchParams.get("action") || "dashboard";
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

    const db = getDb();

    const response = await firstResponse(GET_HANDLERS, { request, url, auth, db, action });

    if (response) {
      return response;
    }

    /* =====================================================
       UNKNOWN GET ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform action.",

        availableActions: [
          "me",
          "dashboard",
          "plans",
          "features",
          "tenants",
          "tenant",
          "tenant-features",
          "feature-requests",
          "audit-log",
          "analytics-traffic",
          "analytics-visitors",
          "analytics-visitor-views",
          "analytics-tenants",
          "analytics-tenant-activity",
          "analytics-recent",
          "bulk-data",
          "cashfree-onboarding",
          "followups",
          "platform-team",
          "users",
          "whatsapp-messaging-config",
          "whatsapp-message-history",
          "subscriptions",
          "subscription-payment-requests",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM GET ERROR:", error);

    return json(
      {
        error: error?.message || "Platform request failed.",
      },
      500,
    );
  }
}

/* =========================================================
   POST
========================================================= */

export async function POST(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.platformAction, body);
    if (invalid) return invalid;

    const action = body.action;
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

    const db = getDb();

    const response = await firstResponse(POST_HANDLERS, { request, body, auth, db, action });

    if (response) {
      return response;
    }

    /* =====================================================
       UNKNOWN POST ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform POST action.",

        availableActions: [
          "add-followup-note",
          "bulk-data",
          "create-free-subscription",
          "create-plan",
          "send-whatsapp-message",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM POST ERROR:", error);

    return json(
      {
        error: error?.message || "Platform request failed.",
      },
      500,
    );
  }
}

/* =========================================================
   PUT
========================================================= */

export async function PUT(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    let body;
    try {
      body = await request.json();
    } catch (error) {
      return json(
        {
          error: "Invalid or empty request body. JSON is required.",
        },
        400,
      );
    }
    const invalid = refuseBody(privateBodies.platformAction, body);
    if (invalid) return invalid;

    const { tenantId, planId } = body;

    const url = new URL(request.url);

    const action = body.action || url.searchParams.get("action");
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

    const db = getDb();

    const response = await firstResponse(PUT_HANDLERS, { request, url, body, auth, db, action, tenantId, planId });

    if (response) {
      return response;
    }

    /* =====================================================
       UNKNOWN PUT ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform PUT action.",

        availableActions: [
          "approve-subscription-payment-request",
          "reject-subscription-payment-request",
          "review-feature-request",
          "change-subscription",
          "update-user-role",
          "update-user",
          "generate-user-pin",
          "update-tenant",
          "update-plan",
          "update-feature",
          "set-feature-availability",
          "set-tenant-feature",
          "set-tenant-access",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM PUT ERROR:", error);

    return json(
      {
        error: error?.message || "Platform update failed.",
      },
      500,
    );
  }
}

/* =========================================================
   DELETE
========================================================= */

export async function DELETE(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.platformAction, body);
    if (invalid) return invalid;

    const { action, userId, tenantId, planId } = body;
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

    const db = getDb();

    const response = await firstResponse(DELETE_HANDLERS, { request, body, auth, db, action, userId, tenantId, planId });

    if (response) {
      return response;
    }

    /* =====================================================
       UNKNOWN DELETE ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform DELETE action.",

        availableActions: ["delete-user", "delete-tenant", "delete-plan"],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM DELETE ERROR:", error);

    return json(
      {
        error: error?.message || "Platform delete failed.",
      },
      500,
    );
  }
}
