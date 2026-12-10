import { v2 as cloudinary } from "cloudinary";
import crypto from "crypto";

/*
 * sharp ships its native binary as an OPTIONAL dependency
 * (@img/sharp-win32-x64, @img/sharp-linux-x64, ...). On a machine whose
 * optional deps were skipped - a lock file generated on another OS, or an
 * `npm install --omit=optional` - a top-level `import sharp` throws
 * "Could not load the sharp module" and every image upload fails.
 *
 * Loaded lazily and cached instead: when the binary is genuinely missing the
 * upload still goes through, just without local optimization (Cloudinary
 * still converts to WebP and applies quality:auto on its side).
 */
let sharpLoader;

async function loadSharp() {
  if (!sharpLoader) {
    sharpLoader = import("sharp")
      .then((mod) => mod.default || mod)
      .catch((error) => {
        console.warn(
          "sharp is unavailable, image optimization will be skipped:",
          error?.message,
        );
        return null;
      });
  }

  return sharpLoader;
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/* =========================================================
   IMAGE OPTIMIZATION SETTINGS
========================================================= */

const MAX_IMAGE_WIDTH = 2000;
const MAX_IMAGE_HEIGHT = 2000;

/*
  85 is a very good balance for product images.

  90  = higher quality / larger file
  85  = recommended
  80  = smaller file / still very good
*/
const WEBP_QUALITY = 85;

/* =========================================================
   OPTIMIZE IMAGE
========================================================= */

async function optimizeImage(buffer) {
  if (!buffer) {
    throw new Error("Image buffer is required");
  }

  const sharp = await loadSharp();

  /*
   * No usable native binary on this host: hand the original to Cloudinary
   * rather than failing an upload the customer can see.
   */
  if (!sharp) {
    console.warn("Image optimization skipped (sharp unavailable).");

    return buffer;
  }

  try {
    const metadata = await sharp(buffer).metadata();

    console.log("Original image:", {
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
      size: `${(buffer.length / 1024 / 1024).toFixed(2)} MB`,
    });

    /*
      Resize only when necessary.

      fit: inside
      - preserves aspect ratio
      - never stretches the image
      - never enlarges smaller images
    */
    let image = sharp(buffer).resize({
      width: MAX_IMAGE_WIDTH,
      height: MAX_IMAGE_HEIGHT,
      fit: "inside",
      withoutEnlargement: true,
    });

    /*
      WebP is ideal for Indocia product images.

      effort:
      4 gives good encoding speed/size balance.

      smartSubsample:
      Helps preserve color/detail in photographic images.
    */
    const optimizedBuffer = await image
      .webp({
        quality: WEBP_QUALITY,
        effort: 4,
        smartSubsample: true,
      })
      .toBuffer();

    console.log("Optimized image:", {
      format: "webp",
      size: `${(optimizedBuffer.length / 1024 / 1024).toFixed(2)} MB`,
      saved: `${((1 - optimizedBuffer.length / buffer.length) * 100).toFixed(
        1,
      )}%`,
    });

    return optimizedBuffer;
  } catch (error) {
    console.error("Image optimization error:", error);
    throw new Error("Failed to optimize image");
  }
}

/* =========================================================
   UPLOAD IMAGE
========================================================= */

export async function uploadImage({ buffer, storefrontId, folder, type }) {
  if (!buffer) {
    throw new Error("Image buffer is required");
  }

  if (!storefrontId) {
    throw new Error("Storefront ID is required");
  }

  if (!folder) {
    throw new Error("Cloudinary folder is required");
  }

  if (!type) {
    throw new Error("Image type is required");
  }

  /*
    ---------------------------------------------------------
    OPTIMIZE BEFORE CLOUDINARY
    ---------------------------------------------------------
  */

  const optimizedBuffer = await optimizeImage(buffer);

  const fileId = crypto.randomUUID();

  const cloudinaryFolder = `indocia/${process.env.NODE_ENV}/${storefrontId}/${folder}/${type}`;

  console.log("Cloudinary folder:", cloudinaryFolder);

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: cloudinaryFolder,

        /*
          We are explicitly uploading the optimized WebP.
        */
        public_id: fileId,

        resource_type: "image",

        /*
          The uploaded resource itself is already optimized.
        */
        format: "webp",

        /*
          Cloudinary delivery optimization.
        */
        quality: "auto",
        fetch_format: "auto",

        /*
          Progressive loading where supported.
        */
        flags: "progressive",
      },

      (error, result) => {
        if (error) {
          console.error("Cloudinary error:", error);
          reject(error);
          return;
        }

        console.log("Cloudinary upload successful:", result?.secure_url);

        resolve(result);
      },
    );

    stream.on("error", (error) => {
      console.error("Cloudinary stream error:", error);
      reject(error);
    });

    stream.end(optimizedBuffer);
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    fileId,
    folder: cloudinaryFolder,

    /*
      Useful if you want to display optimization statistics.
    */
    originalSize: buffer.length,
    optimizedSize: optimizedBuffer.length,
  };
}

/* =========================================================
   DELETE IMAGE
========================================================= */

export async function deleteImage(imageUrl) {
  if (!imageUrl) return null;

  try {
    const url = new URL(imageUrl);

    const uploadIndex = url.pathname.indexOf("/upload/");

    if (uploadIndex === -1) {
      throw new Error("Invalid Cloudinary image URL");
    }

    let publicId = url.pathname.substring(uploadIndex + "/upload/".length);

    /*
      Remove transformation segments if present.

      Example:

      /upload/f_auto,q_auto/v123/indocia/...

      becomes:

      /indocia/...
    */
    const parts = publicId.split("/");

    while (
      parts.length &&
      (parts[0].startsWith("w_") ||
        parts[0].startsWith("h_") ||
        parts[0].startsWith("c_") ||
        parts[0].startsWith("q_") ||
        parts[0].startsWith("f_") ||
        parts[0].startsWith("dpr_") ||
        parts[0].startsWith("fl_"))
    ) {
      parts.shift();
    }

    publicId = parts.join("/");

    /*
      Remove version.
    */
    publicId = publicId.replace(/^v\d+\//, "");

    /*
      Remove file extension.
    */
    publicId = publicId.replace(/\.[^/.]+$/, "");

    publicId = decodeURIComponent(publicId);

    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
      type: "upload",
      invalidate: true,
    });

    return result;
  } catch (error) {
    console.error("Cloudinary delete error:", error);
    throw error;
  }
}

/* =========================================================
   DELETE FOLDER
========================================================= */

export async function deleteFolder(folder) {
  if (!folder) return null;

  try {
    /*
      1. Delete all images inside folder.
    */
    const deleteResult = await cloudinary.api.delete_resources_by_prefix(
      folder,
      {
        resource_type: "image",
        type: "upload",
        invalidate: true,
      },
    );

    /*
      2. Delete empty folder.
    */
    let folderResult = null;

    try {
      folderResult = await cloudinary.api.delete_folder(folder);
    } catch (folderError) {
      /*
        Cloudinary can automatically remove the folder
        after all resources have been deleted.
      */
      console.warn("Cloudinary folder delete warning:", folderError?.message);
    }

    return {
      deleteResult,
      folderResult,
    };
  } catch (error) {
    console.error("Cloudinary deleteFolder error:", error);
    throw error;
  }
}
