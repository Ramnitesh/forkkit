import { X } from "lucide-react";
import { DownloadMenuQR } from "@/components/business/dashboard/lazy";

export default function StorefrontQrModal({
  tenant,
  labels,
  storefrontUrl,
  setShowStorefrontQR,
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm"
      onClick={() => setShowStorefrontQR(false)}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[340px] overflow-auto rounded-2xl bg-card p-3 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          type="button"
          onClick={() => setShowStorefrontQR(false)}
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <div className="mb-2 pr-9">
          <h2 className="text-base font-bold">{labels.shareTitle}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {labels.shareDescription}
          </p>
        </div>

        {/* QR — unchanged */}
        <div className="mx-auto w-full max-w-[240px]">
          <DownloadMenuQR storefrontUrl={storefrontUrl} tenant={tenant} />
        </div>
      </div>
    </div>
  );
}
