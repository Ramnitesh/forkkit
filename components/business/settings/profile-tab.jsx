"use client";

import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Button } from "@/components/ui/button";
import { normalizePhone } from "@/lib/core/phone";
import { Required } from "./settings-fields";

export function ProfileTab({
  renderProfileActions,
  user,
  isBusy,
  setUserField,
  openPhoneChange,
  phoneChangeOpen,
  phoneOtpSent,
  sendingPhoneOtp,
  verifyingPhoneOtp,
  phoneDraft,
  setPhoneDraft,
  sendPhoneOtp,
  phoneOtp,
  setPhoneOtp,
  verifyPhoneOtp,
  phoneOtpSeconds,
  closePhoneChange,
}) {
  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">My profile</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage your personal details and login information.
          </p>
        </div>

        {renderProfileActions()}
      </div>

      {user ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* OWNER NAME */}

          <div>
            <Label>
              Owner name
              <Required />
            </Label>

            <Input
              value={user.name || user.ownerName || ""}
              maxLength={100}
              disabled={isBusy}
              onChange={(e) => setUserField("name", e.target.value)}
              placeholder="Your full name"
              className="mt-1.5 capitalize"
            />
          </div>

          {/* PERSONAL PHONE - verified changes only */}

          <div>
            <Label>
              Personal phone
              <Required />
            </Label>

            <PhoneInput
              disabled
              value={user.phone || ""}
              onChange={() => {}}
            />

            <p className="mt-1 text-xs text-muted-foreground">
              Your verified mobile number. Use OTP to change it.
            </p>

            <div className="mt-2 flex justify-end">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={openPhoneChange}
              >
                Change via OTP
              </Button>
            </div>

            {phoneChangeOpen && (
              <div className="mt-3 space-y-3 rounded-xl border bg-muted/30 p-3">
                <div>
                  <Label htmlFor="profile-new-phone">
                    New mobile number
                  </Label>

                  <PhoneInput
                    id="profile-new-phone"
                    disabled={
                      phoneOtpSent || sendingPhoneOtp || verifyingPhoneOtp
                    }
                    value={phoneDraft}
                    onChange={setPhoneDraft}
                    className="mt-1.5"
                  />
                </div>

                {!phoneOtpSent ? (
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full"
                    disabled={
                      !normalizePhone(phoneDraft) || sendingPhoneOtp
                    }
                    onClick={sendPhoneOtp}
                  >
                    {sendingPhoneOtp ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      "Send OTP"
                    )}
                  </Button>
                ) : (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="min-w-0 flex-1">
                        <Label htmlFor="profile-phone-otp">
                          6-digit OTP
                        </Label>

                        <Input
                          id="profile-phone-otp"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={phoneOtp}
                          onChange={(e) =>
                            setPhoneOtp(
                              e.target.value
                                .replace(/\D/g, "")
                                .slice(0, 6),
                            )
                          }
                          placeholder="Enter OTP"
                          className="mt-1.5 tracking-[0.3em]"
                        />
                      </div>

                      <Button
                        type="button"
                        variant="primary"
                        disabled={
                          phoneOtp.length !== 6 || verifyingPhoneOtp
                        }
                        onClick={verifyPhoneOtp}
                      >
                        {verifyingPhoneOtp ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Verifying...
                          </>
                        ) : (
                          "Verify & update"
                        )}
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        OTP sent to {phoneDraft}
                      </p>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={phoneOtpSeconds > 0 || sendingPhoneOtp}
                        onClick={sendPhoneOtp}
                      >
                        {phoneOtpSeconds > 0
                          ? `Resend in ${Math.floor(phoneOtpSeconds / 60)}:${String(phoneOtpSeconds % 60).padStart(2, "0")}`
                          : "Resend OTP"}
                      </Button>
                    </div>
                  </>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={verifyingPhoneOtp}
                  onClick={closePhoneChange}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border bg-muted p-5 text-sm text-muted-foreground">
          Unable to load your profile.
        </div>
      )}
    </div>
  );
}
