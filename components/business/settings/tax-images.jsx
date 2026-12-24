"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";

const MAX_BYTES = 2 * 1024 * 1024;

/* One image (signature or stamp) for the invoice footer: upload, preview, remove. */
function TaxImage({ label, hint, type, value, tenantId, onChange }) {
  const [uploading, setUploading] = useState(false);

  const upload = async (event) => {
    const file = event.target.files?.[0];

    event.target.value = "";
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Use a PNG, JPG or WebP image");
      return;
    }

    if (file.size > MAX_BYTES) {
      toast.error("Image must be smaller than 2MB");
      return;
    }

    try {
      setUploading(true);

      const formData = new FormData();

      formData.append("file", file);
      formData.append("storefrontId", tenantId);
      formData.append("type", type);
      formData.append("folder", "settings");

      const res = await fetch("/api/business/upload-image", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.url) throw new Error(data.error || "Image upload failed");

      onChange(data.url);
    } catch (error) {
      toast.error(error.message || "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <FormField label={label} hint={hint}>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
          {value ? (
            <img src={value} alt={label} className="h-full w-full object-contain" />
          ) : (
            <span className="text-xs text-muted-foreground">None</span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading || !tenantId} onChange={upload} />
          {uploading && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Uploading...
            </p>
          )}
          {value && !uploading && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange("")}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </FormField>
  );
}

/* Signature and stamp shown above "Authorised signatory" on invoices. */
export function TaxImages({ form, set, tenantId }) {
  return (
    <>
      <TaxImage
        label="Signature"
        hint="Optional. Use a dark signature on a plain or transparent background."
        type="signature"
        value={form.signatureUrl}
        tenantId={tenantId}
        onChange={(url) => set({ signatureUrl: url })}
      />
      <TaxImage
        label="Stamp"
        hint="Optional. Printed on the A4 PDF and the invoice page, not on thermal receipts."
        type="stamp"
        value={form.stampUrl}
        tenantId={tenantId}
        onChange={(url) => set({ stampUrl: url })}
      />
    </>
  );
}

/* The business logo printed at the top of the A4 PDF and the invoice page. */
export function TaxLogo({ form, set, tenantId }) {
  return (
    <TaxImage
      label="Logo"
      hint="Optional. A square or wide logo on a plain background."
      type="logo"
      value={form.logoUrl}
      tenantId={tenantId}
      onChange={(url) => set({ logoUrl: url })}
    />
  );
}
