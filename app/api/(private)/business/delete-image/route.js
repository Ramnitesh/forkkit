import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { deleteImage } from "@/api/_lib/media";

/** DELETE /api/business/delete-image — delete one or more Cloudinary images. */
export async function DELETE(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  try {
    const body = await request.json();

    const storefrontId = body.storefrontId;

    const images = Array.isArray(body.images)
      ? body.images
      : body.image
        ? [body.image]
        : [];

    if (!storefrontId) {
      return err("Storefront ID is required", 400);
    }

    if (!images.length) {
      return err("Cloudinary image URL is required", 400);
    }

    if (String(storefrontId) !== String(user.tenantId)) {
      return err("Unauthorized storefront", 403);
    }

    const results = [];

    for (const imageUrl of images) {
      if (!imageUrl || typeof imageUrl !== "string") {
        results.push({
          imageUrl,
          success: false,
          error: "Invalid Cloudinary image URL",
        });

        continue;
      }

      try {
        const result = await deleteImage(imageUrl);

        results.push({
          imageUrl,
          success: true,
          result,
        });
      } catch (error) {
        console.error("Cloudinary delete error:", error);

        results.push({
          imageUrl,
          success: false,
          error: error?.message || "Image deletion failed",
        });
      }
    }

    const failed = results.filter((item) => !item.success);

    return json({
      success: failed.length === 0,
      count: results.length,
      deleted: results.filter((item) => item.success).length,
      failed: failed.length,
      results,
    });
  } catch (error) {
    console.error("Image delete error:", error);

    return err(error?.message || "Image deletion failed", 500);
  }
}