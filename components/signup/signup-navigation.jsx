"use client";

import { Button } from "@/components/ui/button";
import { ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import { normalizePhone } from "@/lib/core/phone";

/* Back, continue and the send / verify buttons. */
export default function SignupNavigation({
  step,
  setStep,
  loading,
  resendingOtp,
  canNext,
  canPhoneSignup,
  verifiedSignup,
  handlePhoneSignup,
  resendSignupOtp,
  otpSent,
  setOtpSent,
  setOtp,
  f,
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      {/* BACK */}

      {step > 1 ? (
        <Button
          variant="outline"
          type="button"
          disabled={loading}
          onClick={() => setStep(step - 1)}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
      ) : (
        <div />
      )}

      {/* STEP 1 & STEP 2 */}

      {step < 3 && (
        <Button
          type="button"
          disabled={loading || !canNext()}
          onClick={() => {
            if (verifiedSignup && step === 2) {
              return handlePhoneSignup();
            }
            setStep(step + 1);
          }}
          className="bg-primary text-primary-foreground"
          loadingText="Creating your business..."
        >
          {verifiedSignup && step === 2 ? (
            loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating your business...
              </>
            ) : (
              "Create your business"
            )
          ) : (
            <>
              Continue
              <ArrowRight className="h-4 w-4 ml-2" />
            </>
          )}
        </Button>
      )}

      {/* STEP 3 */}

      {step === 3 && (
        <div className="ml-auto flex max-w-full flex-col items-end gap-1.5">
          <div
            className={`relative ${!canPhoneSignup ? "opacity-40" : ""}`}
          >
            <Button
              type="button"
              disabled={!canPhoneSignup}
              onClick={handlePhoneSignup}
              loadingText={
                otpSent ? "Creating your business..." : "Sending OTP..."
              }
            >
              {loading ? (
                <>
                  <Loader2
                    className="h-4 w-4 mr-2 animate-spin"
                    aria-hidden="true"
                  />
                  {otpSent
                    ? "Creating your business..."
                    : "Sending OTP..."}
                </>
              ) : verifiedSignup ? (
                "Create your business"
              ) : otpSent ? (
                "Verify and create business"
              ) : (
                "Send OTP"
              )}
            </Button>

            {!canPhoneSignup && (
              <div className="absolute inset-0 z-10 cursor-not-allowed" />
            )}
          </div>

          {!verifiedSignup && otpSent && (
            <div className="flex max-w-full flex-wrap justify-end gap-x-3 gap-y-1 text-xs">
              <button
                type="button"
                className="text-muted-foreground underline hover:text-foreground"
                onClick={() => {
                  setOtpSent(false);
                  setOtp("");
                }}
                disabled={loading}
              >
                Change number
              </button>

              <button
                type="button"
                className="text-primary underline hover:text-primary/80"
                onClick={resendSignupOtp}
                disabled={
                  loading ||
                  resendingOtp ||
                  !normalizePhone(f.phone)
                }
              >
                {resendingOtp ? "Sending..." : "Resend OTP"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
