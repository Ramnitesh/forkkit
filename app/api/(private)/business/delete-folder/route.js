import { isSafeFolder } from "@/lib/core/media-paths.mjs";
import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { deleteFolder } from "@/api/_lib/media";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/** DELETE /api/business/delete-folder - delete a Cloudinary folder. */
export async function DELETE(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "products", "edit");

  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.deleteFiles, body);
    if (invalid) return invalid;

    const storefrontId = body.storefrontId;

    const folder = String(body.folder || "").trim();

    if (!storefrontId) {
      return err("Storefront ID is required", 400);
    }

    if (!folder) {
      return err("Cloudinary folder is required", 400);
    }

    if (String(storefrontId) !== String(user.tenantId)) {
      return err("Unauthorized storefront", 403);
    }

    /*
     * Only allow folders belonging
     * to the authenticated storefront.
     */

    const safeFolder = folder.replace(/^\/+/, "").replace(/\/+$/, "");

    if (!isSafeFolder(safeFolder)) {
      return err("Invalid Cloudinary folder", 400);
    }

    const prefix = [
      "indocia",
      process.env.NODE_ENV || "development",
      String(storefrontId),
      safeFolder,
    ]
      .join("/")
      .replace(/\/+/g, "/");

    const result = await deleteFolder(`${prefix}/`);

    return json({
      success: true,
      message: "Cloudinary folder deleted",
      result,
    });
  } catch (error) {
    console.error("Cloudinary folder deletion error:", error);

    return err(error?.message || "Failed to delete Cloudinary folder", 500);
  }
}