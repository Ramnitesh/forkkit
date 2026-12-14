"use client";

import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

const ARROW_CLASS =
  "flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 disabled:opacity-30";

/* The features as a story: one per screen, moved only by the reader. */
export function FeatureStory({ open, onOpenChange, features, title }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-950 text-white sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(680px,calc(100dvh-2rem))] sm:w-[380px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border sm:border-white/10"
        >
          <StorySlides features={features} title={title} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* Mounted only while open, so every opening starts at the first feature. */
function StorySlides({ features, title }) {
  const track = useRef(null);
  const [index, setIndex] = useState(0);
  const last = features.length - 1;

  const go = (next) => {
    const el = track.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(last, next)) * el.clientWidth });
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowRight") go(index + 1);
    if (event.key === "ArrowLeft") go(index - 1);
  };

  /* Like a story: the left third goes back, the rest goes forward. */
  const onTap = (event) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    go(event.clientX - left < width / 3 ? index - 1 : index + 1);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className="px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div aria-hidden="true" className="flex gap-1">
          {features.map((item, i) => (
            <span
              key={item.label}
              className={`h-1 flex-1 rounded-full transition-colors ${i <= index ? "bg-primary" : "bg-white/20"}`}
            />
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2.5">
          <img src="/indocia_logo.webp" alt="" className="h-9 w-9 rounded-full object-cover" />
          <DialogPrimitive.Title className="flex-1 text-sm font-semibold">
            {title}
          </DialogPrimitive.Title>
          <span className="text-xs text-slate-400" aria-live="polite">
            {index + 1} of {features.length}
          </span>
          <DialogPrimitive.Close className={ARROW_CLASS} aria-label="Close">
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </div>
      </div>

      <div
        ref={track}
        onClick={onTap}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden"
      >
        {features.map(({ label, text, icon: Icon }) => (
          <section
            key={label}
            className="flex w-full shrink-0 snap-center snap-always flex-col items-center justify-center px-8 text-center"
          >
            <div className="flex h-32 w-32 items-center justify-center rounded-3xl border border-primary/40 bg-primary/15 shadow-2xl shadow-primary/20">
              <Icon aria-hidden="true" className="h-14 w-14 text-primary" />
            </div>
            <h2 className="mt-8 text-2xl font-bold tracking-tight">{label}</h2>
            <p className="mt-3 max-w-[18rem] text-base text-slate-300">{text}</p>
          </section>
        ))}
      </div>

      <div className="flex items-center justify-between px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className={ARROW_CLASS} aria-label="Previous feature">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="text-xs text-slate-400">Swipe to see more</span>
        <button type="button" onClick={() => go(index + 1)} disabled={index === last} className={ARROW_CLASS} aria-label="Next feature">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
