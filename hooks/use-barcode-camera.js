"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/**
 * Camera barcode scanning with html5-qrcode. Render an element with `elementId`
 * for the preview. `cameraState` is "idle", "starting" or "active".
 */
export function useBarcodeCamera({ elementId, onDetect }) {
  const [cameraState, setCameraState] = useState("idle");
  const scannerRef = useRef(null);
  /* Bumped on every start and stop, so a slow start that has been cancelled
     can tell and release the camera. */
  const requestRef = useRef(0);
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;

  const release = async (scanner) => {
    if (!scanner) return;
    if (scanner.isScanning) await scanner.stop();
    scanner.clear();
  };

  const stopCamera = useCallback(async () => {
    requestRef.current += 1;
    const scanner = scannerRef.current;
    scannerRef.current = null;
    setCameraState("idle");

    try {
      await release(scanner);
    } catch (error) {
      console.error("Barcode scanner stop error:", error);
      toast.error("Could not stop the camera. Close this page to release it.");
    }
  }, []);

  useEffect(
    () => () => {
      stopCamera();
    },
    [stopCamera],
  );

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      toast.error(
        window.isSecureContext
          ? "Camera access is not available in this browser. Use a scanner or enter the code."
          : "Camera scanning requires a secure HTTPS connection. Open this page using HTTPS and try again.",
      );
      return;
    }

    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    const cancelled = () => requestRef.current !== requestId;

    try {
      setCameraState("starting");
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      const { Html5Qrcode, Html5QrcodeSupportedFormats: formats } =
        await import("html5-qrcode");
      let cameras = [];
      try {
        cameras = await Html5Qrcode.getCameras();
      } catch (error) {
        console.warn("Could not enumerate cameras; using browser selection.", error);
      }

      const rear = cameras.find((camera) =>
        /back|rear|environment|world/i.test(camera.label),
      );
      const sources = [
        { facingMode: "environment" },
        ...(rear ? [rear.id] : []),
        { facingMode: "user" },
        ...cameras.filter((camera) => camera.id !== rear?.id).map((camera) => camera.id),
      ];
      const config = {
        fps: 10,
        qrbox: (width, height) => ({
          width: Math.min(280, Math.floor(width * 0.9)),
          height: Math.min(120, Math.floor(height * 0.75)),
        }),
        aspectRatio: 1.777,
      };

      let lastError;
      for (const source of sources) {
        if (cancelled()) return;
        const scanner = new Html5Qrcode(elementId, {
          verbose: false,
          formatsToSupport: [
            formats.EAN_13,
            formats.EAN_8,
            formats.CODE_128,
            formats.CODE_39,
            formats.UPC_A,
            formats.UPC_E,
            formats.QR_CODE,
          ],
        });
        scannerRef.current = scanner;

        try {
          await scanner.start(
            source,
            config,
            (text) => {
              if (scannerRef.current !== scanner) return;
              stopCamera();
              onDetectRef.current(text);
              toast.success("Barcode detected");
            },
            () => {},
          );
          if (cancelled()) return await release(scanner);
          setCameraState("active");
          return;
        } catch (error) {
          lastError = error;
          if (scannerRef.current === scanner) scannerRef.current = null;
          await release(scanner).catch((cleanupError) =>
            console.error("Barcode scanner cleanup error:", cleanupError),
          );
        }
      }
      throw lastError || new Error("No camera is available.");
    } catch (error) {
      if (cancelled()) return;
      setCameraState("idle");
      toast.error(
        error?.name === "NotAllowedError"
          ? "Camera access was denied. Allow camera permission and try again."
          : error?.name === "NotFoundError"
            ? "No camera was found on this device."
            : error?.name === "NotReadableError"
              ? "The camera is already in use by another app."
              : error?.message || "Could not start the camera scanner.",
      );
    }
  };

  return { cameraState, startCamera, stopCamera };
}
