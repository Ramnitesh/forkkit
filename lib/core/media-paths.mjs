/*
 * Where a store's images live in Cloudinary:
 * indocia/<environment>/<storeId>/<folder>/<type>/<file>
 */

/* One or more plain path segments; no empty, "." or ".." parts. */
const FOLDER = /^[A-Za-z0-9_-][\w.-]*(\/[A-Za-z0-9_-][\w.-]*)*$/;

export const isSafeFolder = (folder) =>
  typeof folder === "string" && folder.length <= 200 && !folder.includes("..") && FOLDER.test(folder);

const TRANSFORM = /^(w|h|c|q|f|dpr|fl)_/;

/** The public id inside a Cloudinary delivery URL, or null. */
export function publicIdFromUrl(imageUrl) {
  try {
    const { pathname } = new URL(imageUrl);
    const start = pathname.indexOf("/upload/");
    if (start === -1) return null;

    const parts = pathname.slice(start + "/upload/".length).split("/");
    while (parts.length && TRANSFORM.test(parts[0])) parts.shift();

    return decodeURIComponent(
      parts.join("/").replace(/^v\d+\//, "").replace(/\.[^/.]+$/, ""),
    );
  } catch {
    return null;
  }
}

/* Any environment: a store may hold images uploaded from another deployment. */
export function isStoreImage(imageUrl, storeId) {
  const id = publicIdFromUrl(imageUrl);
  if (!id || !storeId || id.split("/").includes("..")) return false;

  const [root, environment, owner, ...rest] = id.split("/");
  return root === "indocia" && Boolean(environment) && owner === String(storeId) && rest.length > 0;
}
