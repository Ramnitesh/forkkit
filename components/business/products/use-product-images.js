"use client";

import { toast } from "sonner";
import { useEffect } from "react";
import { MAX_IMAGE_SIZE } from "./plan-limits";

/* Choosing, removing and uploading product photos. */
export function useProductImages({
  f,
  pendingImageFiles,
  imageLimit,
  freePlan,
  setPendingImageFiles,
  setPendingImagePreviews,
  pendingImagePreviews,
  setPendingDeletedImages,
  setF,
  t,
}) {
  /* =========================================================
     EXISTING IMAGE COUNT
  ========================================================= */

  const getExistingImageCount = () => {
    return f.images
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean).length;
  };

  /* =========================================================
     SELECT IMAGES
  ========================================================= */

  const selectProductImages = (files) => {
    if (!files?.length) {
      return;
    }

    const selectedFiles = Array.from(files);

    const existingCount = getExistingImageCount();

    const currentPendingCount = pendingImageFiles.length;

    const availableSlots = imageLimit - existingCount - currentPendingCount;

    if (availableSlots <= 0) {
      toast.error(
        `Maximum ${imageLimit} image${
          imageLimit !== 1 ? "s" : ""
        } allowed for your plan.`,
      );

      if (freePlan) {
        toast.info("Enable a catalog feature to add more images per item.");
      }

      return;
    }

    if (selectedFiles.length > availableSlots) {
      toast.error(
        `You can only add ${availableSlots} more image${
          availableSlots !== 1 ? "s" : ""
        }. Maximum ${imageLimit} image${
          imageLimit !== 1 ? "s" : ""
        } allowed for your plan.`,
      );

      return;
    }

    const invalidFile = selectedFiles.find(
      (file) => !file.type.startsWith("image/"),
    );

    if (invalidFile) {
      toast.error("Only image files are allowed");

      return;
    }

    const oversizedFile = selectedFiles.find(
      (file) => file.size > MAX_IMAGE_SIZE,
    );

    if (oversizedFile) {
      toast.error(`"${oversizedFile.name}" is larger than 5MB`);

      return;
    }

    const newFiles = [...pendingImageFiles, ...selectedFiles];

    setPendingImageFiles(newFiles);

    const previews = newFiles.map((file) => URL.createObjectURL(file));

    setPendingImagePreviews(previews);

    toast.success(
      `${selectedFiles.length} image${
        selectedFiles.length !== 1 ? "s" : ""
      } selected`,
    );
  };

  /* =========================================================
     REMOVE PENDING IMAGE
  ========================================================= */

  const removePendingImage = (index) => {
    const files = pendingImageFiles.filter((_, i) => i !== index);

    setPendingImageFiles(files);

    setPendingImagePreviews((prev) => {
      const removed = prev[index];

      if (removed) {
        URL.revokeObjectURL(removed);
      }

      return prev.filter((_, i) => i !== index);
    });
  };

  /* =========================================================
     CLEANUP PREVIEW URLS
  ========================================================= */

  useEffect(() => {
    return () => {
      pendingImagePreviews.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  /* =========================================================
     REMOVE EXISTING IMAGE
  ========================================================= */

  const removeProductImage = (index) => {
    const images = f.images
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

    const imageToRemove = images[index];

    if (!imageToRemove) {
      return;
    }

    setPendingDeletedImages((prev) => {
      if (prev.includes(imageToRemove)) {
        return prev;
      }

      return [...prev, imageToRemove];
    });

    setF({
      ...f,
      images: images.filter((_, i) => i !== index).join(","),
    });
  };

  /* =========================================================
     BULK CLOUDINARY UPLOAD
  ========================================================= */

  const uploadPendingProductImages = async (productId) => {
    if (!pendingImageFiles.length) {
      return [];
    }

    if (!t?._id && !t?.id) {
      throw new Error("Storefront information not loaded");
    }

    const token = localStorage.getItem("indocia-token");

    const formData = new FormData();

    pendingImageFiles.forEach((file) => {
      formData.append("files", file);
    });

    formData.append("storefrontId", t._id || t.id);

    formData.append("folder", `products/${productId}`);

    formData.append("type", "image");

    const res = await fetch("/api/business/upload-images", {
      method: "POST",

      headers: {
        Authorization: `Bearer ${token}`,
      },

      body: formData,
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Image upload failed");
    }

    return data.images || [];
  };

  /* =========================================================
     DELETE CLOUDINARY IMAGES
  ========================================================= */

  const deleteImagesFromCloudinary = async (images) => {
    if (!images?.length) {
      return true;
    }

    if (!t?._id && !t?.id) {
      console.error(
        "Cannot delete Cloudinary images: storefront information missing",
      );

      return false;
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/delete-image", {
        method: "DELETE",

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          storefrontId: t._id || t.id,

          images,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error("Cloudinary delete failed:", data);

        return false;
      }

      return data.success === true;
    } catch (error) {
      console.error("Cloudinary delete error:", error);

      return false;
    }
  };

  return {
    getExistingImageCount,
    selectProductImages,
    removePendingImage,
    removeProductImage,
    uploadPendingProductImages,
    deleteImagesFromCloudinary,
  };
}
