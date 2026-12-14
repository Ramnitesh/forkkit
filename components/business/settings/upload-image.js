import { toast } from "sonner";

/* Logo, banner and UPI QR uploads. */
export function createImageUpload({ setUploading, t, setUpi, setBusinessField }) {
  // =========================================================
  // IMAGE UPLOAD
  // =========================================================

  const uploadImage = async (event, type) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be smaller than 5MB");
      event.target.value = "";
      return;
    }

    try {
      setUploading(type);

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        throw new Error("Please login again");
      }

      const storefrontId = t?._id || t?.id;

      if (!storefrontId) {
        throw new Error("Business ID not found");
      }

      const formData = new FormData();

      formData.append("file", file);
      formData.append("storefrontId", storefrontId);
      formData.append("type", type);
      formData.append("folder", "settings");

      const res = await fetch("/api/business/upload-image", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Image upload failed");
      }

      if (!data.url) {
        throw new Error("Image URL was not returned");
      }

      /*
       * The QR lives on paymentSettings.upi.qr, not on a top-level tenant
       * field like logo/banner, so it needs its own setter.
       */
      if (type === "upiQr") {
        setUpi({ qr: data.url });
      } else {
        setBusinessField(type, data.url);
      }

      toast.success(
        type === "logo"
          ? "Logo uploaded successfully"
          : type === "banner"
            ? "Banner uploaded successfully"
            : "UPI QR code uploaded successfully",
      );
    } catch (error) {
      console.error("Upload error:", error);

      toast.error(error.message || "Image upload failed");
    } finally {
      setUploading(null);
      event.target.value = "";
    }
  };

  return { uploadImage };
}
