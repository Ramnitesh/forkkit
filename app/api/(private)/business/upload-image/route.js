import { isSafeFolder } from "@/lib/core/media-paths.mjs";
import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { uploadImage } from "@/api/_lib/media";

/** POST /api/business/upload-image - single image upload to Cloudinary. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "edit");

  if (error) return error;

  try {
    const formData = await request.formData();

    const file = formData.get("file");

    const storefrontId = formData.get("storefrontId");

    const type = formData.get("type");

    const folder = formData.get("folder");

    if (!(file instanceof File)) {
      return err("No image file provided", 400);
    }

    if (!storefrontId) {
      return err("Storefront ID is required", 400);
    }

    if (!type) {
      return err("Image type is required", 400);
    }

    if (!file.type.startsWith("image/")) {
      return err("Only image files are allowed", 400);
    }

    if (file.size > 5 * 1024 * 1024) {
      return err("Image must be smaller than 5MB", 400);
    }

    if (String(storefrontId) !== String(user.tenantId)) {
      return err("Unauthorized storefront", 403);
    }

    if (!isSafeFolder(String(folder || "general")) || !isSafeFolder(String(type))) {
      return err("Invalid image folder", 400);
    }

    const bytes = await file.arrayBuffer();

    const buffer = Buffer.from(bytes);

    const result = await uploadImage({
      buffer,
      storefrontId,
      folder: folder || "general",
      type,
    });

    return json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Image upload error:", error);

    return err(error?.message || "Image upload failed", 500);
  }
}