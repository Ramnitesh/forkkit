"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import UsersTable from "@/components/platform/ui/UsersTable";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function PlatformUsersPage() {
  const [users, setUsers] = useState([]);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadUsers = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const data = await platformApi("users");

      setUsers(data.users || []);
    } catch (err) {
      console.error("Users load error:", err);

      setError(err?.message || "Unable to load users.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.toLowerCase().trim();

    if (!q) return users;

    return users.filter((user) => {
      return (
        user.name?.toLowerCase().includes(q) ||
        user.ownerName?.toLowerCase().includes(q) ||
        // user.email?.toLowerCase().includes(q) ||
        user.phone?.toString().toLowerCase().includes(q) ||
        user.tenantName?.toLowerCase().includes(q) ||
        user.tenantSlug?.toLowerCase().includes(q) ||
        user.role?.toLowerCase().includes(q)
      );
    });
  }, [users, search]);

  if (loading) {
    return <LoadingState />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Users"
        description="Manage users and platform accounts"
        onRefresh={() => loadUsers(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <PlatformSearch
        value={search}
        onChange={setSearch}
        placeholder="Search users, email, store, role..."
      />

      <UsersTable users={filteredUsers} />
    </main>
  );
}
