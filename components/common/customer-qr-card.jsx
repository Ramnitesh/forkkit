"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/*
 * A customer's QR profile. The POS scans it to pick the customer at the
 * counter. Shown only when the business has switched the feature on.
 */
export function CustomerQrCard({ code, name, hint, className = "" }) {
  const [image, setImage] = useState("");

  useEffect(() => {
    if (!code) return undefined;

    let cancelled = false;

    QRCode.toDataURL(code, { width: 480, margin: 2, errorCorrectionLevel: "M" })
      .then((url) => !cancelled && setImage(url))
      .catch(() => !cancelled && setImage(""));

    return () => {
      cancelled = true;
    };
  }, [code]);

  if (!code) return null;

  return (
    <Card className={`border-border p-4 shadow-none ${className}`}>
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <QrCode className="h-4 w-4" /> QR profile
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {hint || "Show this at the counter to be found instantly."}
      </p>

      {image ? (
        <div className="mt-3 flex flex-col items-center gap-2">
          <img
            src={image}
            alt={`QR profile${name ? ` of ${name}` : ""}`}
            className="w-full max-w-48 rounded-lg bg-white"
          />
          <Button asChild variant="outline" size="sm">
            <a href={image} download={`${(name || "customer").replace(/\s+/g, "-")}-qr.png`}>
              <Download className="mr-1 h-3.5 w-3.5" /> Download
            </a>
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
