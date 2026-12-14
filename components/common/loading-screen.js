"use client";

import { useEffect, useState } from "react";
import { FEATURE_HIGHLIGHTS } from "@/components/common/feature-highlights";

const ROTATE_MS = 1200;

/* Kept between loaders, so back-to-back loads carry on instead of restarting. */
let lastIndex = 0;

function useRotatingIndex(length) {
  const [index, setIndex] = useState(() => lastIndex);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % length), ROTATE_MS);
    return () => clearInterval(timer);
  }, [length]);

  useEffect(() => {
    lastIndex = index;
  }, [index]);

  return index;
}

export default function LoadingScreen({
  title = "Loading business...",
  subtitle = "Verifying access",
}) {
  const active = useRotatingIndex(FEATURE_HIGHLIGHTS.length);
  const { label, text, icon: Icon } = FEATURE_HIGHLIGHTS[active];

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-slate-950 px-4 py-6 text-white">
      {/* Background glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-primary/20 blur-3xl motion-safe:animate-pulse" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-fuchsia-500/20 blur-3xl motion-safe:animate-pulse" />
      </div>

      {/* Subtle grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      <div className="relative z-10 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-7">
          {/* Brand */}
          <div className="flex items-center justify-center gap-3">
            <div className="h-14 w-14 shrink-0 rounded-2xl bg-gradient-to-br from-orange-400 via-primary to-fuchsia-500 p-[2px] shadow-lg shadow-primary/30">
              <div className="h-full w-full rounded-[14px] bg-slate-950 p-1">
                <img src="/indocia_logo.webp" alt="" className="h-full w-full rounded-xl object-cover" />
              </div>
            </div>
            <div>
              <div className="text-xl font-bold tracking-tight">Indocia</div>
              <div className="text-xs text-slate-400 sm:text-sm">Everything to run your business</div>
            </div>
          </div>

          {/* One feature at a time; fixed height so the card does not jump */}
          <div aria-hidden="true" className="mt-6 flex h-44 items-center justify-center">
            <div key={label} className="loader-slide flex flex-col items-center text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15">
                <Icon className="h-9 w-9 text-primary" />
              </div>
              <div className="mt-4 text-lg font-semibold">{label}</div>
              <p className="mt-1 max-w-[16rem] text-sm text-slate-400">{text}</p>
            </div>
          </div>

          {/* Position in the list */}
          <div aria-hidden="true" className="mt-2 flex justify-center gap-1.5">
            {FEATURE_HIGHLIGHTS.map((item, i) => (
              <span
                key={item.label}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === active ? "w-4 bg-primary" : "w-1.5 bg-white/20"
                }`}
              />
            ))}
          </div>

          {/* Status */}
          <div role="status" className="mt-3 border-t border-white/10 pt-4 text-center">
            <div className="text-sm font-medium">{title}</div>
            <div className="mt-0.5 text-xs text-slate-400">{subtitle}</div>
          </div>

          {/* Progress line */}
          <div aria-hidden="true" className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="loader-bar h-full w-1/2 rounded-full bg-gradient-to-r from-orange-400 via-primary to-fuchsia-500" />
          </div>
        </div>
      </div>

      {/* Global so the keyframe names are not rewritten by styled-jsx */}
      <style jsx global>{`
        @keyframes loader-bar {
          from {
            transform: translateX(-100%);
          }
          to {
            transform: translateX(200%);
          }
        }
        @keyframes loader-slide {
          from {
            opacity: 0;
            transform: translateX(24px);
          }
        }
        @media (prefers-reduced-motion: no-preference) {
          .loader-bar {
            animation: loader-bar 1.4s ease-in-out infinite;
          }
          .loader-slide {
            animation: loader-slide 0.35s ease-out backwards;
          }
        }
      `}</style>
    </div>
  );
}
