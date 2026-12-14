"use client";

import { Sparkles } from "lucide-react";

/* Back link, logo, step counter and referrer. */
export default function SignupHeader({
  router,
  step,
  verifiedSignup,
  referralName,
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => router.back()}
        className="text-xs text-muted-foreground hover:underline"
      >
        ← Back home
      </button>

      {/* HEADER */}

      <div className="mt-2 mb-4 text-center">
        <div className="inline-flex h-10 w-32 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-black shadow-lg">
          <img
            src="/indocia.webp?v=2"
            alt="Indocia"
            className="h-12 w-28 rounded-xl object-cover"
          />
        </div>

        <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
          Create your business
        </h1>

        <p className="text-sm text-muted-foreground">
          Step {step} of {verifiedSignup ? 2 : 3}
        </p>

        {referralName ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
            <Sparkles className="h-3.5 w-3.5" />
            Referred by {referralName}
          </p>
        ) : null}
      </div>
    </>
  );
}
