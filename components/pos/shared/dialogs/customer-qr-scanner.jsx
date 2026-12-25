"use client";

import { useEffect, useRef, useState } from "react";
import { QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/* Camera scanner for a customer's QR profile; calls onCode with the raw text. */
export function CustomerQrScanner({ onCode, compact = false }) {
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

  /* Compact: a small icon inside the search box; the camera opens just under it. */
  if (compact) {
    return (
      <>
        <button
          type="button"
          aria-label={scanning ? "Stop scanning" : "Scan customer QR"}
          title={scanning ? "Stop scanning" : "Scan customer QR"}
          onClick={() => {
            setError("");
            setScanning((value) => !value);
          }}
          className="absolute right-1.5 top-1.5 flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          {scanning ? <X className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
          {scanning ? "Stop" : "Scan QR"}
        </button>

        {scanning && <div id={regionId} className="mt-2 overflow-hidden rounded-xl" />}

        {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
      </>
    );
  }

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
