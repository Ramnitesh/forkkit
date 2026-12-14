"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDiscardGuard } from "./use-discard-guard";
import { ConfirmDialog } from "./confirm-dialog";

export function BarcodeDialog({
  open,
  onOpenChange,
  products,
  barcodeEnabled,
  onScan,
}) {
  const [value, setValue] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const scannerRef = useRef(null);
  const regionId = "pos-barcode-camera";

  const dirty = Boolean(value.trim());
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (!open) {
      setValue("");
      setScanning(false);
      setCameraError(null);
      scannerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !scanning) return;

    let cancelled = false;

    const start = async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");

        if (cancelled) return;

        const scanner = new Html5Qrcode(regionId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 140 } },
          async (decoded) => {
            try {
              await scanner.stop();
            } catch {
              /* ignore */
            }
            try {
              scanner.clear();
            } catch {
              /* ignore */
            }
            setScanning(false);
            const code = String(decoded || "").trim();

            if (!code) {
              toast.error("Could not read barcode");
              return;
            }

            const match = products.find((product) => {
              const normalizedCode = code
                .trim()
                .replace(/\s+/g, "")
                .toLowerCase();

              return [product?.barcode, product?.id, product?.sku]
                .filter(Boolean)
                .some((field) => {
                  const normalizedField = String(field)
                    .trim()
                    .replace(/\s+/g, "")
                    .toLowerCase();

                  if (!normalizedField || !normalizedCode) return false;
                  if (normalizedField === normalizedCode) return true;

                  if (
                    normalizedField.length >= 3 &&
                    normalizedCode.length >= 3
                  ) {
                    return (
                      normalizedField.includes(normalizedCode) ||
                      normalizedCode.includes(normalizedField)
                    );
                  }

                  return false;
                });
            });

            if (!match) {
              toast.error("No product matches that barcode");
              setValue(code);
              return;
            }

            setValue(code);
            onScan(code);
            onOpenChange(false);
          },
          () => {},
        );
      } catch (error) {
        console.error("Barcode camera error:", error);

        const message = String(error?.message || "");
        const denied =
          error?.name === "NotAllowedError" ||
          error?.name === "PermissionDeniedError" ||
          message.includes("Permission") ||
          message.includes("NotAllowed");

        setCameraError(denied ? "denied" : "failed");
        toast.error(
          denied
            ? "Camera permission blocked - see the steps below"
            : "Could not start the camera",
        );
        setScanning(false);
      }
    };

    start();

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      scannerRef.current = null;

      if (scanner) {
        try {
          if (typeof scanner.stop === "function") {
            scanner.stop().catch(() => {});
          }
        } catch {
          /* ignore */
        }
        try {
          if (typeof scanner.clear === "function") {
            scanner.clear();
          }
        } catch {
          /* ignore */
        }
      }
    };
  }, [open, scanning, onScan, onOpenChange]);

  const submit = () => {
    const code = value.trim();

    if (!code) return;

    const match = products.find((product) =>
      [product?.barcode, product?.id, product?.sku]
        .filter(Boolean)
        .some(
          (field) => String(field).trim().toLowerCase() === code.toLowerCase(),
        ),
    );

    if (!match) {
      toast.error("No product matches that barcode");
      return;
    }

    onScan(code);
    setValue("");
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan or enter barcode</DialogTitle>
          <DialogDescription>
            {barcodeEnabled
              ? "Use a USB scanner, the camera, or type the code."
              : "Product barcode feature is off. Type a product id to add it."}
          </DialogDescription>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-xl bg-foreground">
          <div
            id={regionId}
            className={`min-h-[190px] w-full ${scanning ? "" : "hidden"}`}
          />
          {!scanning && (
            <div className="flex min-h-[190px] flex-col items-center justify-center text-center text-background/70">
              <Camera className="h-8 w-8" />

              {cameraError === "denied" ? (
                <>
                  <p className="mt-2 text-[11px] font-semibold text-white">
                    Camera permission is blocked
                  </p>

                  <div className="mt-1.5 space-y-0.5 text-[10px] leading-relaxed text-white/60">
                    <p>
                      Tap the lock icon in the address bar, set{" "}
                      <strong className="text-white/80">Camera</strong> to
                      Allow, then try again.
                    </p>
                    <p>
                      iPhone: Settings → Safari → Camera, or Settings → this app
                      → Camera.
                    </p>
                    <p>Camera also needs HTTPS or localhost.</p>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-[11px]">
                  {cameraError === "failed"
                    ? "Camera could not start. Check that no other app is using it."
                    : "Camera is off"}
                </p>
              )}

              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-2 h-7 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                onClick={() => {
                  setCameraError(null);
                  setScanning(true);
                }}
              >
                {cameraError ? "Try again" : "Start camera"}
              </Button>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <Input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            placeholder="Barcode or product id"
          />
          <Button type="button" onClick={submit}>
            <ScanLine className="mr-1.5 h-4 w-4" />
            Add
          </Button>
        </div>

        {scanning && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setScanning(false)}
          >
            Stop camera
          </Button>
        )}

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this scan?"
          description="The barcode you entered has not been added to the bill."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}
