"use client";

import { ScanLine, Camera, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { skuFor } from "./product-codes";

export function BarcodeScanner({
  scannerOpen,
  setScannerOpen,
  stopCamera,
  cameraState,
  startCamera,
  scanInput,
  setScanInput,
  scanMatch,
  openEdit,
  cats,
}) {
  return (
    <Dialog
      open={scannerOpen}
      onOpenChange={(next) => {
        setScannerOpen(next);
        if (!next) stopCamera();
      }}
    >
      <DialogContent className="w-[calc(100vw-1rem)] max-w-md overflow-hidden p-0 sm:w-full">
        <div className="flex items-center justify-between bg-neutral-900 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <ScanLine className="h-4 w-4" />
            </span>
            <div>
              <DialogTitle className="text-base">
                Barcode Scanner
              </DialogTitle>
              <p className="text-[11px] text-white/70">
                Scan with device or enter barcode / SKU
              </p>
            </div>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <div className="relative overflow-hidden rounded-xl border bg-black">
            <div
              id="product-barcode-reader"
              className={`aspect-video w-full ${cameraState === "idle" ? "invisible" : ""}`}
            />
            {cameraState === "idle" && (
              <div className="absolute inset-0 grid place-items-center bg-neutral-950 p-5 text-center text-white">
                <div>
                  <Camera className="mx-auto h-7 w-7 text-white/60" />
                  <p className="mt-2 text-sm font-medium">
                    Scan with your camera
                  </p>
                  <p className="mt-1 text-xs text-white/60">
                    Point it at an EAN, UPC or Code 128 barcode.
                  </p>
                </div>
              </div>
            )}
            {cameraState === "starting" && (
              <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/50 text-sm font-medium text-white">
                Starting camera…
              </div>
            )}
            <div className="relative z-20 flex justify-center bg-neutral-900 p-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={cameraState === "idle" ? startCamera : stopCamera}
              >
                {cameraState === "starting" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="mr-1.5 h-3.5 w-3.5" />
                )}
                {cameraState === "starting"
                  ? "Cancel"
                  : cameraState === "active"
                    ? "Stop camera"
                    : "Open camera"}
              </Button>
            </div>
          </div>
          <Input
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            placeholder="Scan or enter barcode / SKU / product name"
            className="h-10 font-mono"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter" && scanMatch) {
                e.preventDefault();
                setScannerOpen(false);
                openEdit(scanMatch);
              }
            }}
          />
          {scanMatch ? (
            <div className="rounded-xl border p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{scanMatch.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {skuFor(scanMatch, cats)}{" "}
                    {scanMatch.barcode ? `• ${scanMatch.barcode}` : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setScannerOpen(false);
                    openEdit(scanMatch);
                  }}
                >
                  Open Product
                </Button>
              </div>
            </div>
          ) : scanInput.trim() ? (
            <p className="text-center text-sm text-muted-foreground">
              No product found for this code
            </p>
          ) : (
            <div className="rounded-xl border border-dashed p-6 text-center">
              <Camera className="mx-auto h-8 w-8 text-neutral-300" />
              <p className="mt-2 text-sm font-medium">Ready to scan</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Use the camera, a USB scanner, or type manually
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
