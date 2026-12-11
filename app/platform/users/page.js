"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import UsersTable from "@/components/platform/ui/UsersTable";
import { platformApi } from "@/components/platform/ui/platformApi";
import Modal from "@/components/platform/ui/Modal";

export default function PlatformUsersPage() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const loadUsers = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);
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
        user.phone?.toString().toLowerCase().includes(q) ||
        user.tenantName?.toLowerCase().includes(q) ||
        user.tenantSlug?.toLowerCase().includes(q) ||
        user.role?.toLowerCase().includes(q)
      );
    });
  }, [users, search]);

  async function saveUser() {
    if (!editing?.id) return;
    try {
      setSaving(true);
      setSaveError("");
      await platformApi("update-user", {
        method: "PUT",
        body: {
          userId: editing.id,
          name: editing.name,
          phone: editing.phone,
        },
      });
      setEditing(null);
      await loadUsers(false);
    } catch (err) {
      setSaveError(err?.message || "Unable to update user.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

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
        placeholder="Search users, phone, store, role..."
      />

      <UsersTable
        users={filteredUsers}
        onEdit={(user) => {
          setSaveError("");
          setEditing({ id: user.id, name: user.name || "", phone: user.phone || "", role: user.role, tenantName: user.tenantName });
        }}
      />

      {editing && (
        <Modal
          title="Edit User"
          description={editing.tenantName ? `Store: ${editing.tenantName}` : "Platform account"}
          onClose={() => !saving && setEditing(null)}
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl border text-sm bg-secondary text-secondary-foreground" disabled={saving}>Cancel</button>
              <button type="button" onClick={saveUser} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
            </div>
          }
        >
          <div className="space-y-4">
            {saveError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{saveError}</div>}
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Name</span>
              <input value={editing.name} onChange={(e) => setEditing((s) => ({ ...s, name: e.target.value }))} className="mt-1 w-full h-11 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500" />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Phone number</span>
              <input value={editing.phone} onChange={(e) => setEditing((s) => ({ ...s, phone: e.target.value }))} className="mt-1 w-full h-11 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500" placeholder="e.g. 9876543210" />
              <span className="mt-1 block text-xs text-slate-400">This is the user's login/mobile number.</span>
            </label>
          </div>
        </Modal>
      )}
    </main>
  );
}
