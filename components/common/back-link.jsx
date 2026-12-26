"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { cn } from "@/lib/utils";

const style =
  "mb-4 flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground";

/* A scroller that can move sideways keeps its own swipes (tables, carousels). */
function scrollsSideways(node) {
  for (let el = node; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

/* On a touch screen, swiping left to right goes back, like the arrow. */
function useSwipeBack(go) {
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    let start = null;

    const onStart = (event) => {
      const touch = event.touches[0];
      const target = event.target;
      const blocked =
        event.touches.length !== 1 ||
        document.querySelector('[role="dialog"], [role="alertdialog"]') ||
        target.closest?.("input, textarea, select, [contenteditable], [data-no-swipe-back]") ||
        scrollsSideways(target);
      start = blocked ? null : { x: touch.clientX, y: touch.clientY };
    };

    const onEnd = (event) => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = Math.abs(touch.clientY - start.y);
      start = null;
      if (dx > 90 && dy < 60 && dx > dy * 2) goRef.current?.();
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
    };
  }, []);
}

/* The back control for detail screens: an arrow and the name of the screen it returns to. */
export function BackLink({ href, onClick, children, className = "" }) {
  const router = useRouter();
  useSwipeBack(() => (href ? router.push(href) : onClick?.()));

  const content = (
    <>
      <ArrowLeft className="h-4 w-4" /> {children}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cn(style, className)}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={cn(style, className)}>
      {content}
    </button>
  );
}

/* A refresh button for a detail screen; it spins until the reload settles. */
export function RefreshIconButton({ onRefresh, className = "" }) {
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);

    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={refresh}
      disabled={refreshing}
      title="Refresh"
      aria-label="Refresh"
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60",
        className,
      )}
    >
      <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
    </button>
  );
}

/* The back control with a refresh button at its right, for a detail screen's top row. */
export function BackBar({ onRefresh, className = "mb-4", ...back }) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <BackLink {...back} className="mb-0" />
      {onRefresh && <RefreshIconButton onRefresh={onRefresh} />}
    </div>
  );
}
