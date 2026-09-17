"use client";

import { useEffect } from "react";

export function PWARegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => {
        console.log("Indocia PWA service worker registered");
      })
      .catch((error) => {
        console.error("Indocia PWA service worker registration failed:", error);
      });
  }, []);

  return null;
}
