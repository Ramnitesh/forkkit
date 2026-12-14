"use client";

import { Check } from "lucide-react";

/* The numbered steps; earlier ones can be reopened. */
export default function StepBar({
  step,
  setStep,
  loading,
  canNext,
  verifiedSignup,
}) {
  const signupSteps = verifiedSignup ? [1, 2] : [1, 2, 3];

  const stepLabels = {
    1: "Business",
    2: "Storefront",
    3: "Verify",
  };

  return (
    <div
      className="mb-3 flex items-center gap-1.5"
      role="group"
      aria-label="Signup steps"
    >
      {signupSteps.map((s) => {
        const active = s === step;
        const done = s < step;
        const reachable = done || active || (s === step + 1 && canNext());

        return (
          <button
            key={s}
            type="button"
            onClick={() => setStep(s)}
            disabled={!reachable || loading}
            aria-current={active ? "step" : undefined}
            aria-label={`Step ${s}: ${stepLabels[s]}`}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed ${
              active
                ? "border-primary bg-primary text-primary-foreground"
                : done
                  ? "border-primary/20 bg-primary/5 text-primary hover:bg-primary/10"
                  : reachable
                    ? "border-transparent bg-muted text-foreground hover:bg-muted/70"
                    : "border-transparent bg-muted/50 text-muted-foreground/60"
            }`}
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${
                active
                  ? "bg-white/25 text-white"
                  : done
                    ? "bg-primary text-primary-foreground"
                    : "bg-white text-muted-foreground"
              }`}
            >
              {done ? (
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              ) : (
                s
              )}
            </span>

            <span className="truncate">{stepLabels[s]}</span>
          </button>
        );
      })}
    </div>
  );
}
