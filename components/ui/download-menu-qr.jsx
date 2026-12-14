"use client";

import { useEffect, useState } from "react";
import { Download, Share, Copy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCallback } from "react";
import { generateMenuPoster } from "@/lib/printing/menu-qr-poster";

/* =========================================================
   COMPONENT
========================================================= */

export default function DownloadMenuQR({
  storefrontUrl,
  tenant,
  purpose = "menu",
}) {
  const [posterUrl, setPosterUrl] = useState("");

  const [loading, setLoading] = useState(false);

  /* =======================================================
     GENERATE POSTER
  ======================================================= */

  useEffect(() => {
    if (!storefrontUrl) {
      setPosterUrl("");
      return;
    }

    let cancelled = false;

    const generate = async () => {
      try {
        setLoading(true);

        const result = await generateMenuPoster({
          storefrontUrl,
          tenant,
          purpose,
        });

        if (!cancelled) {
          setPosterUrl(result);
        }
      } catch (error) {
        console.error("Failed to generate menu QR:", error);

        if (!cancelled) {
          setPosterUrl("");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    generate();

    return () => {
      cancelled = true;
    };
  }, [storefrontUrl, tenant, purpose]);

  /* =======================================================
     COPY TO CLIPBOARD
  ======================================================= */

  const handleCopyToClipboard = useCallback(() => {
    if (!storefrontUrl) return;

    navigator.clipboard.writeText(storefrontUrl).then(() => {
      // Optional: could add visual feedback
    });
  }, [storefrontUrl]);

  /* =======================================================
     DOWNLOAD
  ======================================================= */

  const handleDownload = () => {
    if (!posterUrl) return;

    const link = document.createElement("a");

    const safeName = tenant?.name
      ? tenant.name.replace(/[^a-z0-9]/gi, "-").toLowerCase()
      : "menu";

    link.download = `${safeName}-${
      purpose === "review" ? "google-review" : "menu"
    }-qr.png`;

    link.href = posterUrl;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
  };

  /* =======================================================
     SHARE
  ======================================================= */

  const handleShare = useCallback(async () => {
    if (!storefrontUrl) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${tenant?.name || "Our Store"} - Menu`,
          text: `Explore ${tenant?.name || "our store"} online`,
          url: storefrontUrl,
        });
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Sharing failed:", error);
          window.open(storefrontUrl, "_blank", "noopener,noreferrer");
        }
      }
    } else {
      window.open(storefrontUrl, "_blank", "noopener,noreferrer");
    }
  }, [storefrontUrl, tenant]);

  /* =======================================================
     UI
  ======================================================= */

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        {loading ? (
          <div className="flex aspect-square w-full max-w-[400px] items-center justify-center rounded-xl border bg-muted">
            <p className="text-sm text-muted-foreground">
              Generating QR poster...
            </p>
          </div>
        ) : posterUrl ? (
          <div className="w-full max-w-[400px] overflow-hidden rounded-xl border bg-white shadow-sm">
            {/* QR Code - clickable to share */}
            <button
              type="button"
              onClick={handleShare}
              className="block w-full cursor-pointer rounded-full hover:opacity-90 transition-opacity"
              title="Share QR on social media"
            >
              <img
                src={posterUrl}
                alt={`QR ${
                  purpose === "review" ? "for Google reviews" : "menu"
                } for ${tenant?.name || "store"}`}
                className="block h-auto w-full"
              />
            </button>
          </div>
        ) : (
          <div className="flex aspect-square w-full max-w-[400px] items-center justify-center rounded-xl border bg-muted">
            <p className="text-sm text-muted-foreground">
              QR preview unavailable
            </p>
          </div>
        )}
      </div>

      {/* Icon-only horizontal action buttons: Download, Share, Close */}
      <div className="flex gap-2">
        {/* Download button - icon only, square, full width */}
        <Button
          type="button"
          onClick={handleDownload}
          disabled={!posterUrl || loading}
          className="flex-1 rounded-full bg-secondary text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-5 w-5" />
        </Button>

        {/* Share button - icon only, square, full width */}
        <Button
          type="button"
          onClick={handleShare}
          disabled={!storefrontUrl}
          className="flex-1 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Share className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
