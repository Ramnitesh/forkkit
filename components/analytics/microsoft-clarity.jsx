"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SCRIPT_ID = "microsoft-clarity-business-website";

function isExcludedRoute(pathname) {
  return (
    pathname === "/platform" ||
    pathname.startsWith("/platform/") ||
    pathname === "/partner" ||
    pathname.startsWith("/partner/")
  );
}

function stopClarity() {
  if (typeof window === "undefined") return;

  if (typeof window.clarity === "function") {
    window.clarity("stop");
  }

  delete window.clarity;
}

function unloadClarity() {
  stopClarity();
  document.getElementById(SCRIPT_ID)?.remove();
}

function loadClarity(projectId) {
  if (document.getElementById(SCRIPT_ID)) return;

  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
  script.onload = () => {
    if (isExcludedRoute(window.location.pathname)) {
      unloadClarity();
    }
  };
  document.head.appendChild(script);
}

export default function MicrosoftClarity() {
  const pathname = usePathname();
  const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;

  useEffect(() => {
    if (!projectId) return;

    if (isExcludedRoute(pathname)) {
      unloadClarity();
      return;
    }

    loadClarity(projectId);
  }, [pathname, projectId]);

  useEffect(() => {
    return () => {
      unloadClarity();
    };
  }, []);

  return null;
}
