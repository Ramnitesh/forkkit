"use client";

import { useCallback, useEffect, useState } from "react";

import {
  Building2,
  CheckCircle2,
  CreditCard,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Store,
  User,
} from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import ProfileInfo from "@/components/platform/ui/ProfileInfo";
import RoleBadge from "@/components/platform/ui/RoleBadge";
import StoreSlugLink from "@/components/ui/store-slug-link";
import {
  getStoredUser,
  platformApi,
} from "@/components/platform/ui/platformApi";

export default function PlatformProfilePage() {
  const [user, setUser] = useState(null);

  const [tenants, setTenants] = useState([]);
  const [users, setUsers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadProfile = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const storedUser = getStoredUser();

      setUser(storedUser);

      const [tenantsData, usersData] = await Promise.all([
        platformApi("tenants"),
        platformApi("users"),
      ]);

      setTenants(tenantsData.tenants || []);

      setUsers(usersData.users || []);
    } catch (err) {
      console.error("Profile load error:", err);

      setError(err?.message || "Unable to load profile.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (loading) {
    return <LoadingState cards={4} />;
  }

  const userEmail = user?.email || "";

  const userPhone = user?.phone || user?.phoneNumber || "";

  const ownerName =
    user?.name || user?.ownerName || user?.fullName || "Not available";

  const role = user?.role || "owner";

  let business = null;

  if (user?.tenantId) {
    business = tenants.find(
      (tenant) => String(tenant.id) === String(user.tenantId),
    );
  }

  if (!business && user?.id) {
    const matchedUser = users.find(
      (item) => String(item.id) === String(user.id),
    );

    if (matchedUser?.tenantId) {
      business = tenants.find(
        (tenant) => String(tenant.id) === String(matchedUser.tenantId),
      );
    }
  }

  if (!business && userEmail) {
    business = tenants.find(
      (tenant) => tenant.email?.toLowerCase() === userEmail.toLowerCase(),
    );
  }

  if (!business && tenants.length === 1) {
    business = tenants[0];
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="My Profile"
        description="View your logged-in account and business details"
        onRefresh={() => loadProfile(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="max-w-5xl space-y-6">
        {/* USER ACCOUNT */}

        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-6 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center">
                <User className="h-8 w-8" />
              </div>

              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold">{ownerName}</h2>

                  <RoleBadge role={role} />
                </div>

                <p className="text-sm text-indigo-100 mt-1">
                  Logged-in user account
                </p>
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <ProfileInfo icon={User} label="Owner Name" value={ownerName} />

              <ProfileInfo
                icon={Mail}
                label="Login Email"
                value={userEmail || "Not available"}
              />

              <ProfileInfo
                icon={Phone}
                label="Login Phone"
                value={userPhone || "Not available"}
              />

              <ProfileInfo icon={ShieldCheck} label="Role" value={role} />

              <ProfileInfo
                icon={User}
                label="User ID"
                value={user?.id || "Not available"}
              />

              <ProfileInfo
                icon={Building2}
                label="Business ID"
                value={user?.tenantId || business?.id || "Not available"}
              />
            </div>
          </div>
        </section>

        {/* BUSINESS */}

        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Building2 className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Business Details
                </h2>

                <p className="text-sm text-slate-500 mt-0.5">
                  Store information is kept separate from your personal login
                  details.
                </p>
              </div>
            </div>
          </div>

          {!business ? (
            <div className="p-8 text-center">
              <Building2 className="h-10 w-10 text-slate-300 mx-auto" />

              <p className="mt-3 text-sm text-slate-500">
                No business details found for this account.
              </p>
            </div>
          ) : (
            <div className="p-6">
              <div className="mb-6">
                <h3 className="text-xl font-bold text-slate-900">
                  {business.name || "Unnamed Business"}
                </h3>

                {business.slug && (
                  <p className="text-sm text-slate-400 mt-1">
                    <StoreSlugLink slug={business.slug} />
                  </p>
                )}
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <ProfileInfo
                  icon={Building2}
                  label="Business Name"
                  value={business.name}
                />

                <ProfileInfo
                  icon={Mail}
                  label="Business Email"
                  value={business.email}
                />

                <ProfileInfo
                  icon={MessageCircle}
                  label="WhatsApp Number"
                  value={
                    business.whatsappNumber ||
                    business.whatsapp ||
                    "Not available"
                  }
                />

                <ProfileInfo
                  icon={Phone}
                  label="Business Phone"
                  value={
                    business.phone || business.phoneNumber || "Not available"
                  }
                />

                <ProfileInfo
                  icon={MapPin}
                  label="Address"
                  value={business.address}
                />

                <ProfileInfo
                  icon={Store}
                  label="Store Slug"
                  value={
                    business.slug ? (
                      <StoreSlugLink slug={business.slug} />
                    ) : (
                      "Not available"
                    )
                  }
                />

                <ProfileInfo
                  icon={Store}
                  label="Template"
                  value={business.template}
                />

                <ProfileInfo
                  icon={CreditCard}
                  label="Subscription"
                  value={
                    business.planName || business.subscriptionPlan || "Free"
                  }
                />

                <ProfileInfo
                  icon={CheckCircle2}
                  label="Subscription Status"
                  value={business.subscriptionStatus || "Not available"}
                />
              </div>
            </div>
          )}
        </section>

        {/* SEPARATION NOTICE */}

        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
          <div className="flex gap-3">
            <ShieldCheck className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />

            <div>
              <h3 className="font-semibold text-blue-900">
                Account information is separate from business information
              </h3>

              <p className="text-sm text-blue-700 mt-1">
                Your login email and personal phone belong to your user account.
                The business email, WhatsApp number and business phone belong to
                the store and can be managed independently.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
