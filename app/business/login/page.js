"use client";
import { storeBusinessSession } from "@/lib/auth/business-session";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import LoadingScreen from "@/components/common/loading-screen";
import { toast } from "sonner";
import { ArrowLeft, Check, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/auth/phone-auth";
import { normalizePhone } from "@/lib/core/phone";
import { PinInput } from "@/components/ui/pin-input";

const OTP_LENGTH = 6;
const PIN_LENGTH = 4;
const PIN_PATTERN = new RegExp(`^\\d{${PIN_LENGTH}}$`);
const OTP_EXPIRY_SECONDS = 60;

export default function BusinessLogin() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinVisible, setPinVisible] = useState(false);
  const [flow, setFlow] = useState("pin");
  const [pinMessage, setPinMessage] = useState("");
  const [verifiedAccessToken, setVerifiedAccessToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [phoneLocked, setPhoneLocked] = useState(false);
  const [signupAfterPin, setSignupAfterPin] = useState(false);
  /* "Forgot PIN?": the OTP sign-in asks for a new one. */
  const [resetPin, setResetPin] = useState(false);

  const [otpPhone, setOtpPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(false);

  const [timeLeft, setTimeLeft] = useState(0);

  const otpRefs = useRef([]);

  // --------------------------------------------------
  // FORMAT TIMER
  // --------------------------------------------------
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
      .toString()
      .padStart(2, "0");

    const secs = (seconds % 60).toString().padStart(2, "0");

    return `${mins}:${secs}`;
  };

  // --------------------------------------------------
  // START OTP TIMER
  // --------------------------------------------------
  const startOtpTimer = () => {
    setTimeLeft(OTP_EXPIRY_SECONDS);
  };

  // --------------------------------------------------
  // OTP COUNTDOWN
  // --------------------------------------------------
  useEffect(() => {
    if (!otpSent || timeLeft <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          clearInterval(timer);
          return 0;
        }

        return current - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [otpSent, timeLeft]);

  // --------------------------------------------------
  // SEND OTP
  // --------------------------------------------------
  const submit = async (e) => {
    e.preventDefault();

    if (!normalizePhone(phone)) {
      toast.error("Please enter a valid mobile number");
      return;
    }

    setLoading(true);

    try {
      /* One common OTP entry point: after verification the server decides
         whether this number belongs to a business or should create one. */
      await requestLoginOtp(phone, {
        allowExistingUser: true,
      });

      setOtpSent(true);
      setPhoneLocked(true);
      setOtpPhone(phone);
      setCode("");
      startOtpTimer();

      toast.success("OTP sent to your phone");

      // Focus first OTP box
      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 100);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to send OTP";

      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const completeLogin = (data) => {
    storeBusinessSession();
    localStorage.setItem("indocia-user", JSON.stringify(data.user));
    localStorage.setItem("indocia-tenant", JSON.stringify(data.tenant));
    toast.success(`Welcome, ${data.user.name}`);
    setCheckingAuth(true);
    router.replace(data.redirect || "/business");
  };

  const redirectPlatformAdmin = (data) => {
    if (data.code !== "platform_login_required") return false;
    router.replace("/platform/login");
    return true;
  };

  // --------------------------------------------------
  // VERIFY OTP
  // --------------------------------------------------
  const verifyOtp = async (e) => {
    e.preventDefault();

    if (timeLeft <= 0) {
      toast.error("OTP has expired. Please request a new OTP.");
      return;
    }

    if (code.length !== OTP_LENGTH) {
      toast.error("Please enter the complete 6-digit OTP");
      return;
    }

    setLoading(true);
    setVerifyingOtp(true);

    try {
      const accessToken = await verifyLoginOtp(phone, code);

      const res = await fetch("/api/business/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone,
          accessToken,
          ...(resetPin ? { setupPin: true } : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (redirectPlatformAdmin(data)) return;
        throw new Error(data.error || "Login failed");
      }

      if (data.needsSignup) {
        /* A new number still has to choose a PIN before signup. The login
           API signs the hashed PIN so signup can save it after verification. */
        setVerifiedAccessToken(accessToken);
        setSignupAfterPin(true);
        setPin("");
        setConfirmPin("");
        setFlow("set-pin");
        toast.success("OTP verified. Create a 4-digit PIN to continue.");
        return;
      }

      if (data.requiresPinSetup) {
        setVerifiedAccessToken(accessToken);
        setSignupAfterPin(false);
        setPin("");
        setConfirmPin("");
        setFlow("set-pin");
        toast.success("OTP verified. Create a 4-digit PIN for future sign-ins.");
        return;
      }

      completeLogin(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Login failed");
    } finally {
      setVerifyingOtp(false);
      setLoading(false);
    }
  };

  const signInWithPin = async (e) => {
    e.preventDefault();

    if (!normalizePhone(phone) || !PIN_PATTERN.test(pin)) {
      toast.error("Enter a valid mobile number and 4-digit PIN");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/business/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, pin }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (redirectPlatformAdmin(data)) return;
        if (data.code === "pin_not_set") {
          setFlow("otp");
          setOtpSent(false);
          setPinMessage(
            "No PIN is set yet. Verify your mobile number with an OTP to create one.",
          );
          return;
        }
        throw new Error(data.error || "Login failed");
      }

      completeLogin(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const savePin = async (e) => {
    e.preventDefault();

    if (!PIN_PATTERN.test(pin)) {
      toast.error("PIN must contain exactly 4 digits");
      return;
    }
    if (pin !== confirmPin) {
      toast.error("PINs do not match");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/business/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          accessToken: verifiedAccessToken,
          pin,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (redirectPlatformAdmin(data)) return;
        throw new Error(data.error || "Could not save your PIN");
      }

      if (signupAfterPin) {
        if (!data.needsSignup || !data.pinSetupToken) {
          throw new Error("Could not prepare your PIN for signup. Please try again.");
        }

        sessionStorage.setItem(
          "indocia-verified-signup",
          JSON.stringify({
            phone: normalizePhone(phone),
            accessToken: verifiedAccessToken,
            pinSetupToken: data.pinSetupToken,
          }),
        );
        toast.success("PIN created. Let’s set up your business.");
        router.replace("/signup?verified=1");
        return;
      }

      completeLogin(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save your PIN");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // OTP INPUT
  // --------------------------------------------------
  const handleOtpChange = (index, value) => {
    const digit = value.replace(/\D/g, "").slice(-1);

    const digits = code.split("");

    // Make sure array has 6 positions
    while (digits.length < OTP_LENGTH) {
      digits.push("");
    }

    digits[index] = digit;

    const nextCode = digits.join("").slice(0, OTP_LENGTH);

    setCode(nextCode);

    // Move to next box
    if (digit && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }

    // Auto verify when 6 digits entered
    if (nextCode.length === OTP_LENGTH && timeLeft > 0) {
      // Don't submit immediately if loading
      setTimeout(() => {
        document.getElementById("business-login-form")?.requestSubmit();
      }, 100);
    }
  };

  // --------------------------------------------------
  // OTP BACKSPACE
  // --------------------------------------------------
  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (!code[index] && index > 0) {
        otpRefs.current[index - 1]?.focus();
      }
    }

    if (e.key === "ArrowLeft" && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }

    if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  // --------------------------------------------------
  // PASTE OTP
  // --------------------------------------------------
  const handleOtpPaste = (e) => {
    e.preventDefault();

    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!pasted) return;

    setCode(pasted);

    const focusIndex = Math.min(pasted.length, OTP_LENGTH - 1);

    otpRefs.current[focusIndex]?.focus();

    if (pasted.length === OTP_LENGTH && timeLeft > 0) {
      setTimeout(() => {
        document.getElementById("business-login-form")?.requestSubmit();
      }, 100);
    }
  };

  // --------------------------------------------------
  // WEB OTP API
  // Automatically reads SMS OTP where supported
  // --------------------------------------------------
  useEffect(() => {
    if (!otpSent || !phoneLocked || timeLeft <= 0) {
      return;
    }

    if (typeof window === "undefined" || !("OTPCredential" in window)) {
      return;
    }

    let cancelled = false;

    const readOtp = async () => {
      try {
        const abortController = new AbortController();

        // Store controller so cleanup can abort it
        window.__indociaOtpAbortController = abortController;

        const credential = await navigator.credentials.get({
          otp: {
            transport: ["sms"],
          },
          signal: abortController.signal,
        });

        if (!cancelled && credential?.code) {
          const otp = credential.code.replace(/\D/g, "").slice(0, OTP_LENGTH);

          setCode(otp);

          setTimeout(() => {
            otpRefs.current[Math.min(otp.length, OTP_LENGTH - 1)]?.focus();
          }, 50);

          if (otp.length === OTP_LENGTH && timeLeft > 0) {
            setTimeout(() => {
              document.getElementById("business-login-form")?.requestSubmit();
            }, 200);
          }
        }
      } catch {
        // Web OTP is optional.
        // User can still enter OTP manually.
      }
    };

    readOtp();

    return () => {
      cancelled = true;

      try {
        window.__indociaOtpAbortController?.abort();
      } catch {}
    };
  }, [otpSent, phoneLocked, timeLeft > 0]);

  // --------------------------------------------------
  // RESEND OTP
  // --------------------------------------------------
  const resendOtp = async () => {
    if (!normalizePhone(phone)) {
      toast.error("Please enter a valid mobile number");
      return;
    }

    setResendingOtp(true);

    try {
      await requestLoginOtp(phone, {
        allowExistingUser: true,
      });

      setOtpPhone(phone);
      setCode("");
      startOtpTimer();

      toast.success("A new OTP was sent");

      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 100);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to resend OTP",
      );
    } finally {
      setResendingOtp(false);
    }
  };

  // --------------------------------------------------
  // CHANGE NUMBER
  // --------------------------------------------------
  const changeNumber = () => {
    setPhoneLocked(false);
    setOtpSent(false);
    setFlow("otp");
    setCode("");
    setPin("");
    setConfirmPin("");
    setSignupAfterPin(false);
    setTimeLeft(0);

    setTimeout(() => {
      document.getElementById("business-phone")?.focus();
    }, 100);
  };

  const backToPin = () => {
    setResetPin(false);
    setFlow("pin");
    setVerifiedAccessToken("");
    setOtpSent(false);
    setPhoneLocked(false);
    setCode("");
    setSignupAfterPin(false);
    setTimeLeft(0);
  };

  const backToLogin = () => {
    setFlow("otp");
    setVerifiedAccessToken("");
    setOtpSent(false);
    setPhoneLocked(false);
    setCode("");
    setPin("");
    setConfirmPin("");
    setSignupAfterPin(false);
    setTimeLeft(0);
  };

  // --------------------------------------------------
  // CHECK AUTH
  // --------------------------------------------------
  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    if (token) {
      try {
        const storedUser = localStorage.getItem("indocia-user");
        const user = storedUser ? JSON.parse(storedUser) : null;

        if (user?.role) {
          router.replace(user.role === "admin" ? "/platform" : "/business");
          setCheckingAuth(true);
          return;
        }

        localStorage.removeItem("indocia-token");
        localStorage.removeItem("indocia-user");
        localStorage.removeItem("indocia-tenant");
      } catch {
        localStorage.removeItem("indocia-token");
        localStorage.removeItem("indocia-user");
        localStorage.removeItem("indocia-tenant");
      }
    }

    setCheckingAuth(false);
  }, [router]);

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------
  if (checkingAuth) {
    return (
      <LoadingScreen
        title="Checking login..."
        subtitle="Verifying your account"
      />
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 p-4 sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-[-8rem] h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative mx-auto grid min-h-[calc(100dvh-2rem)] max-w-5xl lg:min-h-[620px] lg:grid-cols-[1.05fr_0.95fr] lg:overflow-hidden lg:rounded-3xl lg:border lg:border-slate-200 lg:bg-white lg:shadow-xl lg:shadow-slate-900/10">
        <section className="relative hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-10 text-white lg:flex lg:flex-col">
          <Link href="/" className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-white/70 transition hover:text-white"><ArrowLeft className="h-4 w-4" />Back to home</Link>
          <div className="my-auto max-w-sm"><div className="primary-solid inline-flex h-12 w-36 items-center justify-center overflow-hidden rounded-xl bg-primary p-1.5 shadow-lg shadow-primary/25"><img src="/indocia.webp?v=2" alt="Indocia" className="h-full w-full rounded-lg object-cover" /></div><p className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-primary-foreground/80">Business owner portal</p><h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight">Run your business from one place.</h1><p className="mt-4 text-sm leading-6 text-white/70">Manage your storefront, orders, customers, payments, team and more with Indocia.</p></div>
          <div className="space-y-3 border-t border-white/10 pt-6 text-sm text-white/80">{["Use your mobile number to continue", "Use your PIN or verify with OTP", "New here? Create your business after verification"].map((item) => <div key={item} className="flex items-center gap-3"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20"><Check className="h-3 w-3 text-primary-foreground" /></span>{item}</div>)}</div>
        </section>
        <section className="flex items-center justify-center px-2 py-8 sm:p-6 lg:p-10">
      <Card className="w-full max-w-md rounded-2xl border border-slate-200 bg-card p-5 shadow-lg shadow-slate-900/10 sm:p-7 lg:rounded-none lg:border-0 lg:bg-card lg:p-0 lg:shadow-none">
        <Link href="/" className="hidden">
          ← Back home
        </Link>

        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground lg:hidden"><ArrowLeft className="h-3.5 w-3.5" />Back to home</Link>

        <div className="mb-7 mt-5 text-center lg:text-left">
          <div className="primary-solid inline-flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-primary p-1 shadow-lg shadow-primary/20 lg:hidden">
            <img
              src="/indocia.webp?v=2"
              alt="Indocia"
              className="h-full w-full rounded-lg object-cover"
            />
          </div>

          <p className="mt-5 text-xs font-bold uppercase tracking-[0.14em] text-primary">Indocia Owner</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">
            {flow === "set-pin" ? "Create your PIN" : "Welcome"}
          </h1>

          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {flow === "set-pin"
              ? signupAfterPin
                ? "OTP verified. Create and confirm a 4-digit PIN to continue setting up your business."
                : "OTP verified. Create and confirm a 4-digit PIN. Next time, sign in without requesting an OTP."
              : flow === "otp" && otpSent
                ? `Enter the 6-digit OTP sent to ${otpPhone}.`
                : flow === "otp"
                  ? "Verify your mobile number with an OTP to sign in or create your business."
                  : "Enter your mobile number and 4-digit PIN to sign in. Use “Sign in with OTP” below if you don't have a PIN."}
          </p>
        </div>

        <AsyncSubmitForm
          id="business-login-form"
          onSubmit={
            flow === "pin"
              ? signInWithPin
              : flow === "set-pin"
                ? savePin
                : otpSent
                  ? verifyOtp
                  : submit
          }
          className="space-y-5"
        >
          {/* PHONE */}
          <div>
            <Label htmlFor="business-phone">Mobile number</Label>

            <PhoneInput
              id="business-phone"
              name="tel-national"
              autoComplete="tel-national"
              value={phone}
              disabled={phoneLocked || flow === "set-pin" || loading}
              onChange={setPhone}
              required
            />
          </div>

          {flow === "pin" && (
            <PinInput id="business-pin" label="4-digit PIN" value={pin} onChange={setPin} visible={pinVisible} onVisibleChange={setPinVisible} autoComplete="current-password" />
          )}
          {flow !== "set-pin" && pinMessage && (
            <p role="status" className="text-sm text-amber-700">{pinMessage}</p>
          )}

          {flow === "set-pin" && (
            <>
              <PinInput id="business-new-pin" label="Create 4-digit PIN" value={pin} onChange={setPin} visible={pinVisible} onVisibleChange={setPinVisible} />
              <PinInput id="business-confirm-pin" label="Confirm PIN" value={confirmPin} onChange={setConfirmPin} visible={pinVisible} onVisibleChange={setPinVisible} />
            </>
          )}

          {/* OTP */}
          {flow === "otp" && otpSent && (
            <div className="space-y-3">
              <Label>Enter OTP</Label>

              {/* 6 OTP BOXES */}
              <div
                className="flex justify-center gap-2 sm:gap-3"
                onPaste={handleOtpPaste}
              >
                {Array.from({
                  length: OTP_LENGTH,
                }).map((_, index) => (
                  <Input
                    key={index}
                    ref={(element) => {
                      otpRefs.current[index] = element;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={1}
                    value={code[index] || ""}
                    disabled={loading || resendingOtp}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    className="h-12 min-w-0 flex-1 max-w-[44px] px-0 text-center text-lg font-semibold sm:h-14 sm:max-w-[48px]"
                    aria-label={`OTP digit ${index + 1}`}
                  />
                ))}
              </div>

              <p className="text-center text-xs text-muted-foreground">
                Enter the 6-digit code sent to{" "}
                <span className="font-medium">{otpPhone}</span>
              </p>
            </div>
          )}

          {/* MAIN BUTTON */}
          <Button
            type="submit"
            disabled={
              loading ||
              resendingOtp ||
              (flow === "pin" && pin.length !== PIN_LENGTH) ||
              (flow === "set-pin" &&
                (pin.length !== PIN_LENGTH || confirmPin.length !== PIN_LENGTH)) ||
              (flow === "otp" && otpSent && code.length !== OTP_LENGTH)
            }
            variant="primary"
            className="h-11 w-full"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />

                {flow === "pin"
                  ? "Signing in..."
                  : flow === "set-pin"
                    ? "Saving PIN..."
                    : verifyingOtp
                      ? "Verifying OTP..."
                      : "Sending OTP..."}
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4 mr-2" />

                {flow === "pin"
                  ? "Sign in with PIN"
                  : flow === "set-pin"
                    ? signupAfterPin
                      ? "Save PIN & continue"
                      : "Save PIN & sign in"
                    : otpSent
                      ? "Verify OTP"
                      : "Send OTP"}
              </>
            )}
          </Button>

          {/* OTP ACTIONS */}
          {flow === "otp" && otpSent && (
            <div className="flex items-center justify-between text-xs">
              {/* ONLY SHOW WHEN NUMBER IS LOCKED */}
              {phoneLocked && (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 text-muted-foreground underline"
                  onClick={changeNumber}
                  disabled={loading || resendingOtp}
                >
                  Change number
                </Button>
              )}

              <Button
                type="button"
                variant="link"
                className={`h-auto p-0 text-primary underline ${ !phoneLocked ? "ml-auto" : "" }`}
                onClick={resendOtp}
                disabled={loading || resendingOtp || timeLeft > 0}
                loadingText="Sending..."
              >
                {timeLeft > 0
                  ? `Resend OTP in ${formatTime(timeLeft)}`
                  : "Resend OTP"}
              </Button>
            </div>
          )}

          {/* EXPIRED MESSAGE */}
          {flow === "otp" && otpSent && timeLeft <= 0 && (
            <p className="text-center text-xs text-destructive">
              Your OTP has expired. Please request a new OTP.
            </p>
          )}

        </AsyncSubmitForm>
        {flow === "pin" && (
          <button
            type="button"
            className="mt-3 w-full text-center text-sm text-primary underline"
            onClick={() => { setResetPin(true); setPinMessage("Verify your mobile number with an OTP to set a new PIN."); setSignupAfterPin(false); setOtpSent(false); setFlow("otp"); }}
          >
            Forgot PIN?
          </button>
        )}
        {flow === "pin" && (
          <button
            type="button"
            className="mt-4 h-11 w-full rounded-lg border border-primary px-4 text-sm font-semibold text-primary transition hover:bg-primary/5"
            onClick={() => { setResetPin(false); setPinMessage(""); setSignupAfterPin(false); setOtpSent(false); setFlow("otp"); }}
          >
            Sign in with OTP
          </button>
        )}
        {flow === "otp" && !otpSent && (
          <button type="button" className="mt-4 w-full text-center text-sm text-primary underline" onClick={() => { setSignupAfterPin(false); setFlow("pin"); }}>
            Already have a PIN? Sign in
          </button>
        )}
        {flow === "otp" && otpSent && (
          <button type="button" className="mt-4 w-full text-center text-sm font-medium text-primary underline" onClick={backToPin} disabled={loading || resendingOtp}>
            Back to PIN sign-in
          </button>
        )}
        {flow === "set-pin" && (
          <button type="button" className="mt-4 w-full text-sm text-primary underline" onClick={backToLogin} disabled={loading}>
            Back to sign in
          </button>
        )}
        <div className="mt-7 flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-success" />{flow === "pin" ? "Sign in securely with your PIN" : "Secure OTP verification"}</div>
      </Card>
        </section>
      </div>
    </div>
  );
}
