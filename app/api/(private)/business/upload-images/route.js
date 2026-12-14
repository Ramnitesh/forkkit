import { isSafeFolder } from "@/lib/core/media-paths.mjs";
import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { uploadImage } from "@/api/_lib/media";

/** POST /api/business/upload-images - bulk image upload (max 5) to Cloudinary. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "edit");

  if (error) return error;

  try {
    const formData = await request.formData();

    const files = formData.getAll("files");

    const storefrontId = formData.get("storefrontId");

    const type = formData.get("type");

    const folder = formData.get("folder");

    if (files.length > 5) {
      return err("Maximum 5 images can be uploaded at once", 400);
    }

    if (!files.length) {
      return err("No image files provided", 400);
    }

    if (!storefrontId) {
      return err("Storefront ID is required", 400);
    }

    if (!type) {
      return err("Image type is required", 400);
    }

    if (String(storefrontId) !== String(user.tenantId)) {
      return err("Unauthorized storefront", 403);
    }

    if (!isSafeFolder(String(folder || "general")) || !isSafeFolder(String(type))) {
      return err("Invalid image folder", 400);
    }

    const uploadedImages = [];

    for (const file of files) {
      if (!(file instanceof File) || !file.type.startsWith("image/")) {
        return err("Only image files are allowed", 400);
      }

      if (file.size > 5 * 1024 * 1024) {
        return err("Each image must be smaller than 5MB", 400);
      }

      const bytes = await file.arrayBuffer();

      const buffer = Buffer.from(bytes);

      const result = await uploadImage({
        buffer,
        storefrontId,
        folder: folder || "general",
        type,
      });

      uploadedImages.push(result);
    }

    return json({
      success: true,
      count: uploadedImages.length,
      images: uploadedImages,
    });
  } catch (error) {
    console.error("Bulk image upload error:", error);

    return err(error?.message || "Image upload failed", 500);
  }
}