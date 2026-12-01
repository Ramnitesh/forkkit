"use client";

import { useCallback, useEffect, useState } from "react";
import { Mail, Phone, ShieldCheck, User } from "lucide-react";

import LoadingState from "@/components/platform/ui/LoadingState";
import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import ProfileInfo from "@/components/platform/ui/ProfileInfo";
import RoleBadge from "@/components/platform/ui/RoleBadge";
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

  if (loading) return <LoadingState cards={4} />;

  const name = user?.name || "Platform Admin";

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="My Profile"
        description="Your platform administrator account"
        onRefresh={() => loadProfile(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 p-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <User className="h-7 w-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-slate-900">{name}</h2>
            <p className="mt-1 text-sm text-slate-500">Signed-in account</p>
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
    </main>
  );
}
