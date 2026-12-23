"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import PageHeader from "@/components/common/page-header";
import SearchInput from "@/components/common/search-input";
import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Input } from "@/components/ui/input";
import UsersTable from "@/components/platform/ui/UsersTable";
import { platformApi } from "@/components/platform/ui/platformApi";
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function PlatformUsersPage() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [generating, setGenerating] = useState(false);
  const [newPin, setNewPin] = useState("");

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

  const { pageRows, pagination } = useClientPagination(filteredUsers, search.trim());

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

  async function generatePin() {
    if (!editing?.id) return;
    try {
      setGenerating(true);
      setSaveError("");
      const data = await platformApi("generate-user-pin", {
        method: "PUT",
        body: { userId: editing.id },
      });
      setNewPin(data.pin);
      toast.success("New PIN generated");
    } catch (err) {
      setSaveError(err?.message || "Unable to generate a PIN.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Users"
        description="Manage users and platform accounts"
        onRefresh={() => loadUsers(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search users, phone, store, role..." className="mb-4 max-w-xl" />

      <UsersTable
        users={pageRows}
        loading={loading}
        pagination={pagination}
        searching={Boolean(search.trim())}
        onEdit={(user) => {
          setSaveError("");
          setNewPin("");
          setEditing({ id: user.id, name: user.name || "", phone: user.phone || "", role: user.role, tenantName: user.tenantName });
        }}
      />

      {editing && (
        <Modal
          title="Edit User"
          description={editing.tenantName ? `Store: ${editing.tenantName}` : "Platform account"}
          onClose={() => !saving && setEditing(null)}
          onSave={saveUser}
          requireChanges
          saving={saving}
          saveLabel="Save"
        >
          <div className="space-y-4">
            <ErrorAlert>{saveError}</ErrorAlert>
            <FormField label="Name" htmlFor="user-name">
              <Input id="user-name" value={editing.name} onChange={(e) => setEditing((s) => ({ ...s, name: e.target.value }))} />
            </FormField>
            <FormField label="Phone number" htmlFor="user-phone" hint="This is the user's login/mobile number.">
              <Input id="user-phone" value={editing.phone} onChange={(e) => setEditing((s) => ({ ...s, phone: e.target.value }))} placeholder="e.g. 9876543210" />
            </FormField>
            <FormField
              label="Login PIN"
              htmlFor="user-pin"
              hint="Generating replaces the current PIN. It is shown once; share it with the user."
            >
              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" onClick={generatePin} disabled={generating || saving}>
                  {generating ? "Generating..." : "Generate PIN"}
                </Button>
                {newPin && (
                  <span id="user-pin" className="font-mono text-lg font-semibold tracking-widest text-foreground">
                    {newPin}
                  </span>
                )}
              </div>
            </FormField>
          </div>
        </Modal>
      )}
    </main>
  );
}
