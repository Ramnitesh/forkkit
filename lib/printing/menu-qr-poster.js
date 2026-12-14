/* Draws a store's QR poster and returns it as a PNG data URL. */

import { getReadableTextColor } from "@/lib/utils";
import { drawReviewPoster } from "./menu-qr-review-poster.js";
import { drawMenuPoster } from "./menu-qr-menu-poster.js";

export const generateMenuPoster = async ({ storefrontUrl, tenant, purpose }) => {
  const canvas = document.createElement("canvas");

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas is not supported");
  }

  const W = 1080;

  /*
   * Review poster is intentionally shorter now.
   * This removes the excessive blank space below
   * the Google logo.
   */
  const H = purpose === "review" ? 1120 : 1200;

  canvas.width = W;
  canvas.height = H;

  const primaryColor = getReadableTextColor(tenant?.primaryColor) || "#0788C9";

  const secondaryColor = tenant?.accentColor || "#C99A5B";

  const backgroundColor = tenant?.backgroundColor || "#FFFFFF";

  if (purpose === "review") {
    return drawReviewPoster({ canvas, ctx, storefrontUrl, tenant, primaryColor });
  }

  return drawMenuPoster({
    canvas,
    ctx,
    storefrontUrl,
    tenant,
    W,
    H,
    primaryColor,
    secondaryColor,
    backgroundColor,
  });
};
