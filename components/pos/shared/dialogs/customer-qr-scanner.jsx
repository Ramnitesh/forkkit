"use client";

import { useEffect, useRef, useState } from "react";
import { QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/* Camera scanner for a customer's QR profile; calls onCode with the raw text. */
export function CustomerQrScanner({ onCode }) {
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const onCodeRef = useRef(onCode);
  const regionId = "pos-customer-qr-camera";

  onCodeRef.current = onCode;

  useEffect(() => {
    if (!scanning) return undefined;

    let cancelled = false;
    let scanner = null;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");

        if (cancelled) return;

        scanner = new Html5Qrcode(regionId);

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decoded) => {
            if (cancelled) return;
            setScanning(false);
            onCodeRef.current?.(String(decoded || "").trim());
          },
          () => {},
        );
      } catch {
        if (!cancelled) {
          setError("Could not open the camera. Check camera permission.");
          setScanning(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (scanner) {
        Promise.resolve(scanner.stop())
          .then(() => scanner.clear())
          .catch(() => {});
      }
    };
  }, [scanning]);

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="h-10 w-full gap-2 text-xs font-semibold"
        onClick={() => {
          setError("");
          setScanning((value) => !value);
        }}
      >
        {scanning ? <X className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
        {scanning ? "Stop scanning" : "Scan customer QR"}
      </Button>

      {scanning && <div id={regionId} className="overflow-hidden rounded-xl" />}

      {error && <p className="text-[11px] text-danger">{error}</p>}
    </div>
  );
}
