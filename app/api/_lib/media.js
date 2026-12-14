/**
 * Shared Cloudinary wrappers for business upload/delete routes.
 * The underlying module is imported lazily so the heavy lib is only loaded
 * when a media route is actually hit.
 */

export async function uploadImage(...args) {
  const cloudinary = await import("@/lib/core/cloudinary");
  return cloudinary.uploadImage(...args);
}

export async function deleteImage(...args) {
  const cloudinary = await import("@/lib/core/cloudinary");
  return cloudinary.deleteImage(...args);
}

export async function deleteFolder(...args) {
  const cloudinary = await import("@/lib/core/cloudinary");
  return cloudinary.deleteFolder(...args);
}