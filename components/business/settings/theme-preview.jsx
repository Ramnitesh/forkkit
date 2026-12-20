"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";

import { THEME_PREVIEW_MESSAGE, THEME_PREVIEW_PARAM } from "@/lib/storefront/theme-preview";

const VIEWS = {
  mobile: { label: "Mobile", Icon: Smartphone, width: 390, height: 720 },
  desktop: { label: "Web", Icon: Monitor, width: 1280, height: 800 },
};

/*
 * Live preview of the tenant's real storefront in an iframe. Unsaved theme
 * values are posted into it (see TenantThemeProvider); nothing is saved. One
 * iframe stays mounted and is only resized when the view changes, so
 * switching Mobile/Web neither reloads it nor refetches the storefront.
 */
export function ThemePreview({ slug, theme }) {
  const [view, setView] = useState("desktop");
  const [ready, setReady] = useState(false);
  const [scale, setScale] = useState(1);
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const themeRef = useRef(theme);
  const { width, height } = VIEWS[view];

  /* Phones default to mobile; set after mount to avoid a hydration mismatch. */
  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) setView("mobile");
  }, []);

  const post = () => {
    frameRef.current?.contentWindow?.postMessage(
      { type: THEME_PREVIEW_MESSAGE, theme: themeRef.current },
      window.location.origin,
    );
  };

  /* The storefront announces itself once it has mounted its listener. */
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type !== `${THEME_PREVIEW_MESSAGE}:ready`) return;
      setReady(true);
      post();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const { primary, accent, logo, banner } = theme;
  useEffect(() => {
    themeRef.current = { primary, accent, logo, banner };
    if (ready) post();
  }, [primary, accent, logo, banner, ready]);

  /* Shrink the viewport to fit the panel so the desktop view stays whole. */
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.min(1, entry.contentRect.width / width));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [width]);

  const src = useMemo(
    () => (slug ? `/t/${encodeURIComponent(slug)}?${THEME_PREVIEW_PARAM}=1` : ""),
    [slug],
  );

  if (!slug) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
        Save your store link to see a live preview.
      </div>
    );
  }

  const isMobile = view === "mobile";

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Storefront preview</h3>
        <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Preview device">
          {Object.entries(VIEWS).map(([id, { label, Icon }]) => (
            <button
              key={id}
              type="button"
              aria-label={`${label} preview`}
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={`rounded-md p-1.5 ${view === id ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      <div ref={boxRef} className="w-full overflow-hidden">
        <div
          className="mx-auto"
          style={{ width: width * scale, height: (height + (isMobile ? 0 : 32)) * scale }}
        >
          <div
            className={`origin-top-left overflow-hidden border bg-background shadow-sm ${
              isMobile ? "rounded-[2.5rem] border-[10px] border-foreground/80" : "rounded-lg"
            }`}
            style={{ width, transform: `scale(${scale})` }}
          >
            {!isMobile && (
              <div className="flex h-8 items-center gap-1.5 border-b bg-muted px-3">
                <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
                <span className="ml-3 truncate rounded bg-card px-2 py-0.5 text-xs text-muted-foreground">
                  {slug}.indocia.in
                </span>
              </div>
            )}
            <iframe
              ref={frameRef}
              src={src}
              title="Storefront preview"
              style={{ width: "100%", height: isMobile ? height - 20 : height }}
              className="block border-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
