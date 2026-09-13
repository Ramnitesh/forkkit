"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import LoadingScreen from "@/components/loading-screen";
import { toast } from "sonner";
import { LogIn } from "lucide-react";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";

export default function BusinessLogin() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpPhone, setOtpPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await requestLoginOtp(phone);
      setOtpSent(true);
      setOtpPhone(phone);
      setCode("");
      toast.success("OTP sent to your phone");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const accessToken = await verifyLoginOtp(phone, code);

      const res = await fetch("/api/business/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, accessToken }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      // Same storage as normal login
      localStorage.setItem("indocia-token", data.token);
      localStorage.setItem("indocia-user", JSON.stringify(data.user));
      localStorage.setItem("indocia-tenant", JSON.stringify(data.tenant));

      toast.success(`Welcome, ${data.user.name}`);
      setCheckingAuth(true);
      router.replace(data.redirect || "/business");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    setLoading(true);

    try {
      await requestLoginOtp(phone);
      setOtpPhone(phone);
      setCode("");
      toast.success("A new OTP was sent");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to resend OTP",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // --------------------------------------------------
    // CHECK IF USER IS ALREADY LOGGED IN
    // --------------------------------------------------
    const token = localStorage.getItem("indocia-token");

    if (token) {
      try {
        const storedUser = localStorage.getItem("indocia-user");
        const user = storedUser ? JSON.parse(storedUser) : null;

        if (user?.role) {
          router.replace(user.role === "admin" ? "/platform" : "/business");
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

    // No token -> show login page
    setCheckingAuth(false);
  }, []);

  // --------------------------------------------------
  // DON'T SHOW LOGIN PAGE WHILE CHECKING AUTH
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
    <>
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-rose-50 p-4">
        <Card className="w-full max-w-md p-8 shadow-xl">
          <Link href="/" className="text-xs text-muted-foreground">
            ← Back home
          </Link>
          <div className="mt-4 mb-6 text-center">
            <div className="inline-flex h-10 w-32 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 text-white text-xl font-black shadow-lg">
              <img
                src="/indocia.webp"
                alt="Indocia"
                className="h-12 w-28 rounded-xl object-cover"
              />
            </div>
            <h1 className="mt-3 text-2xl font-bold">Indocia Owner</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to manage your storefront
            </p>
          </div>
          <form onSubmit={otpSent ? verifyOtp : submit} className="space-y-4">
            <div>
              <Label>Mobile number</Label>
              <Input
                type="tel"
                value={phone}
                maxLength={10}
                onChange={(e) => {
                  const nextPhone = e.target.value.replace(/\D/g, "");
                  setPhone(nextPhone);
                  if (otpSent && nextPhone !== otpPhone) {
                    setOtpSent(false);
                    setCode("");
                  }
                }}
                required
              />
            </div>
            {otpSent && (
              <div>
                <Label>OTP</Label>
                <Input
                  inputMode="numeric"
                  value={code}
                  maxLength={6}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>
            )}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? (
                "Please wait..."
              ) : (
                <>
                  <LogIn className="h-4 w-4 mr-2" />
                  {otpSent ? "Verify and sign in" : "Send OTP"}
                </>
              )}
            </Button>
            {otpSent && (
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  className="text-muted-foreground underline"
                  onClick={() => {
                    setOtpSent(false);
                    setCode("");
                  }}
                  disabled={loading}
                >
                  Change number
                </button>
                <button
                  type="button"
                  className="text-primary underline"
                  onClick={resendOtp}
                  disabled={loading || phone.length !== 10}
                >
                  Resend OTP
                </button>
              </div>
            )}
          </form>
        </Card>
      </div>
    </>
  );
}
