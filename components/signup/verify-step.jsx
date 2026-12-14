"use client";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";

/* Step 3: owner name, phone number and the code. */
export default function VerifyStep({
  f,
  set,
  verifiedSignup,
  otpSent,
  setOtpSent,
  setOtp,
  otp,
  otpPhone,
  timeLeft,
  otpRefs,
  loading,
  handlePhoneSignup,
  handleOtpChange,
  handleOtpKeyDown,
  handleOtpPaste,
}) {
  return (
    <>
      <h2 className="text-xl font-bold mb-1">Your details</h2>

      <p className="text-sm text-muted-foreground mb-5">
        Verify your mobile number to create your business.
      </p>

      <div className="space-y-4">
        {/* A direct signup still verifies both name and phone here.
            Login-originated signup already captured number via OTP
            and asks for name before the business steps. */}
        {!verifiedSignup && (
          <div>
            <Label>Your name *</Label>

            <Input
              placeholder="Your name"
              value={f.ownerName}
              maxLength={20}
              onChange={(e) => set("ownerName", e.target.value)}
            />
          </div>
        )}

        {!verifiedSignup && (
          <div>
            <Label>Phone number *</Label>
            <PhoneInput
              value={f.phone}
              onChange={(nextPhone) => {
                set("phone", nextPhone);
                if (otpSent && nextPhone !== otpPhone) {
                  setOtpSent(false);
                  setOtp("");
                }
              }}
              required
            />
          </div>
        )}

        {!verifiedSignup && otpSent && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Enter OTP</Label>

              <span className="text-sm font-medium text-muted-foreground">
                {timeLeft > 0
                  ? `Resend in ${timeLeft}s`
                  : "6-digit code"}
              </span>
            </div>

            <AsyncSubmitForm
              id="signup-phone-otp-form"
              className="flex justify-center gap-2 sm:gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                return handlePhoneSignup();
              }}
              onPaste={handleOtpPaste}
            >
              {Array.from({ length: 6 }).map((_, index) => (
                <Input
                  key={index}
                  ref={(element) => {
                    otpRefs.current[index] = element;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={
                    index === 0 ? "one-time-code" : "off"
                  }
                  maxLength={1}
                  value={otp[index] || ""}
                  disabled={loading}
                  onChange={(e) =>
                    handleOtpChange(index, e.target.value)
                  }
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  className="h-12 min-w-0 flex-1 max-w-[44px] px-0 text-center text-lg font-semibold sm:h-14 sm:max-w-[48px]"
                  aria-label={`OTP digit ${index + 1}`}
                />
              ))}
            </AsyncSubmitForm>

            <p className="text-center text-xs text-muted-foreground">
              Enter the 6-digit code sent to{" "}
              <span className="font-medium">{otpPhone}</span>
            </p>
          </div>
        )}
      </div>
    </>
  );
}
