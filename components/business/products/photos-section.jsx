"use client";

import Link from "next/link";
import { Upload, X } from "lucide-react";
import { Label } from "@/components/ui/label";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";

export function PhotosSection({
  salonMode,
  totalImageCount,
  imageLimit,
  freePlan,
  labels,
  uploadingImage,
  selectProductImages,
  f,
  removeProductImage,
  pendingImageFiles,
  pendingImagePreviews,
  saving,
  removePendingImage,
  existingImageCount,
  pendingDeletedImages,
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <Label>{salonMode ? "Service images" : "Product images"}</Label>

        <span className="text-xs text-muted-foreground">
          {totalImageCount}/{imageLimit}
        </span>
      </div>

      <p
        className={`mt-0.5 text-[11px] ${freePlan ? "text-amber-600" : "text-muted-foreground"}`}
      >
        {freePlan ? (
          <Link
            href={featureDetailsHref("catalog250")}
            className="font-semibold text-primary underline underline-offset-2 hover:opacity-80"
            title="Add more images per product"
          >
            Enable feature for more images
          </Link>
        ) : (
          `Up to ${imageLimit} images per ${labels.item.toLowerCase()}`
        )}{" "}
        · JPG, PNG, WEBP · Max 5MB each
      </p>

      <div className="mt-2 space-y-2">
        {/* Upload area */}

        <label
          className={`flex min-h-12 items-center justify-center rounded-lg border border-dashed px-3 py-2 transition ${uploadingImage || totalImageCount >= imageLimit ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-neutral-50"}`}
        >
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            disabled={uploadingImage || totalImageCount >= imageLimit}
            onChange={(e) => {
              selectProductImages(e.target.files);

              e.target.value = "";
            }}
          />

          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 shrink-0 text-neutral-500" />
            <div className="text-sm font-medium">
              {uploadingImage
                ? "Uploading..."
                : totalImageCount >= imageLimit
                  ? "Image limit reached"
                  : "Add images"}
            </div>
          </div>
        </label>

        {/* EXISTING IMAGES */}

        {f.images && (
          <div>
            <div className="mb-1 text-[11px] font-medium text-muted-foreground">
              Uploaded images
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {f.images
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean)
                .map((url, index) => (
                  <div
                    key={`${url}-${index}`}
                    className="relative aspect-square rounded-lg overflow-hidden border bg-neutral-100"
                  >
                    <img
                      src={url}
                      alt={`${labels.item} image ${index + 1}`}
                      className="w-full h-full object-cover"
                    />

                    <button
                      type="button"
                      onClick={() => removeProductImage(index)}
                      className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                    >
                      <X className="h-4 w-4" />
                    </button>

                    {index === 0 && (
                      <div className="absolute bottom-1 left-1 right-1">
                        <span className="text-[10px] bg-black/70 text-white px-2 py-1 rounded">
                          Main image
                        </span>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* PENDING IMAGES */}

        {pendingImageFiles.length > 0 && (
          <div>
            <div className="mb-1 text-[11px] font-medium text-muted-foreground">
              Waiting for upload ({pendingImageFiles.length})
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {pendingImageFiles.map((file, index) => (
                <div
                  key={`${file.name}-${file.size}-${index}`}
                  className="relative aspect-square rounded-lg overflow-hidden border bg-neutral-100"
                >
                  <img
                    src={pendingImagePreviews[index]}
                    alt={file.name}
                    className="w-full h-full object-cover"
                  />

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => removePendingImage(index)}
                    className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  {existingImageCount === 0 && index === 0 && (
                    <div className="absolute bottom-1 left-1 right-1">
                      <span className="text-[10px] bg-black/70 text-white px-2 py-1 rounded">
                        Main image
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PENDING DELETED */}

        {pendingDeletedImages.length > 0 && (
          <div className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
            {pendingDeletedImages.length} image
            {pendingDeletedImages.length !== 1 ? "s" : ""} marked for
            deletion. They will be removed from Cloudinary after you save.
          </div>
        )}
      </div>
    </div>
  );
}
