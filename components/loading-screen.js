"use client";

export default function LoadingScreen({
  title = "Loading business...",
  subtitle = "Verifying access",
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white flex items-center justify-center">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-primary/20 blur-3xl animate-pulse" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-fuchsia-500/20 blur-3xl animate-pulse" />
        <div className="absolute top-1/2 left-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl" />
      </div>

      {/* Subtle grid */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Loading Card */}
      <div className="relative z-10 w-[90%] max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-white/[0.06] backdrop-blur-xl px-8 py-10 shadow-2xl shadow-black/30">
          {/* Logo */}
          <div className="relative mx-auto mb-7 h-24 w-24">
            {/* Outer animated ring */}
            <div className="absolute inset-0 rounded-3xl border border-primary/40/30 animate-ping" />

            {/* Gradient ring */}
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-orange-400 via-primary to-fuchsia-500 p-[2px] shadow-xl shadow-primary/30">
              <div className="h-full w-full rounded-[22px] bg-slate-950 p-2">
                <img
                  src="/indocia_logo.webp"
                  alt="Indocia"
                  className="h-full w-full rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>

          {/* Brand */}
          <div className="text-center">
            <div className="text-xl font-bold tracking-tight">Indocia</div>

            <div className="mt-1 text-sm text-slate-400">
              Your business, online in <span className="font-semibold text-primary">60 seconds</span>
            </div>
          </div>

          {/* Loading indicator */}
          <div className="mt-8 flex justify-center">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-orange-400 animate-bounce [animation-delay:-0.3s]" />
              <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
              <span className="h-2 w-2 rounded-full bg-fuchsia-400 animate-bounce" />
            </div>
          </div>

          {/* Status */}
          <div className="mt-5 text-center">
            <div className="text-sm font-medium text-white">{title}</div>

            <div className="mt-1 text-xs text-slate-500">{subtitle}</div>
          </div>

          {/* Progress line */}
          <div className="mt-7 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-orange-400 via-primary to-fuchsia-500 animate-[loading_1.5s_ease-in-out_infinite]" />
          </div>
        </div>

        {/* Bottom text */}
        <div className="mt-5 text-center text-[11px] text-slate-600">
          Securely preparing your storefront
        </div>
      </div>

      {/* Animation */}
      <style jsx>{`
        @keyframes loading {
          0% {
            transform: translateX(-100%);
          }
          50% {
            transform: translateX(100%);
          }
          100% {
            transform: translateX(200%);
          }
        }
      `}</style>
    </div>
  );
}
