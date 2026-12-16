"use client";

import { useCallback, useEffect, useState } from "react";
import { Mail, Phone, ShieldCheck, User } from "lucide-react";

import PageSkeleton from "@/components/common/page-skeleton";
import ErrorAlert from "@/components/common/error-alert";
import PageHeader from "@/components/common/page-header";
import ProfileInfo from "@/components/platform/ui/ProfileInfo";
import RoleBadge from "@/components/platform/ui/RoleBadge";
import LoginPinForm from "@/components/common/login-pin-form";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function PlatformProfilePage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      setError("");
      const result = await platformApi("me");
      setUser(result.user || null);
    } catch (err) {
      console.error("Platform profile load error:", err);
      setError(err?.message || "Unable to load your profile.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (loading) return <PageSkeleton cards={4} />;

  const name = user?.name || "Platform Admin";

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="My Profile"
        description="Your platform administrator account"
        onRefresh={() => loadProfile(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <section className="max-w-4xl overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-4 border-b border-border p-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <User className="h-7 w-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-foreground">{name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Signed-in account</p>
          </div>
          <RoleBadge role={user?.role || "admin"} />
        </div>

        <div className="grid gap-4 p-6 sm:grid-cols-2">
          <ProfileInfo icon={User} label="Name" value={name} />
          {/* <ProfileInfo
            icon={Mail}
            label="Email"
            value={user?.email || "Not available"}
          /> */}
          <ProfileInfo
            icon={Phone}
            label="Phone"
            value={user?.phone || "Not available"}
          />
          <ProfileInfo
            icon={ShieldCheck}
            label="Role"
            value={user?.role || "admin"}
          />
          <ProfileInfo
            icon={User}
            label="Account ID"
            value={user?.id || "Not available"}
          />
        </div>
      </section>

      {user && (
        <section className="mt-4 max-w-4xl rounded-2xl border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-foreground">Login PIN</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            Sign in with your mobile number and this PIN, without an OTP.
          </p>
          <LoginPinForm
            hasPin={Boolean(user.hasLoginPin)}
            save={(body) => platformApi("set-login-pin", { method: "POST", body })}
            onSaved={() => setUser((current) => ({ ...current, hasLoginPin: true }))}
          />
        </section>
      )}
    </main>
  );
}
