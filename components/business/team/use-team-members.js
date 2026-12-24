"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { DEFAULT_STAFF_PERMISSIONS } from "@/lib/auth/permissions";
import { token } from "@/components/business/team/helpers";

export default function useTeamMembers({ confirm }) {
  /* members tab */
  const [members, setMembers] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    role: "staff",
    outletId: "",
    responsibility: "",
  });
  const [newPerms, setNewPerms] = useState([...DEFAULT_STAFF_PERMISSIONS]);
  const [editFor, setEditFor] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editPerms, setEditPerms] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const [expandedId, setExpandedId] = useState(null);

  const loadMembers = useCallback(async () => {
    try {
      const res = await fetch("/api/business/team", {
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load team");

      setMembers(payload.members || []);
      setOutlets(payload.outlets || []);
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  /* ---------------- members tab actions ---------------- */

  const addMember = async () => {
    if (!form.name.trim()) {
      toast.error("Please enter the member name");
      return;
    }

    if (!form.phone.trim()) {
      toast.error("Please enter the phone number");
      return;
    }

    setAdding(true);

    try {
      const res = await fetch("/api/business/team", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone,
          email: form.email.trim() || undefined,
          role: form.role,
          outletId: form.outletId || undefined,
          responsibility: form.responsibility.trim() || undefined,
          permissions: form.role === "manager" ? [] : newPerms,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to add member");

      toast.success(
        `${form.name} added - they can sign in with OTP and set a PIN`,
      );

      setShowAdd(false);
      setForm({
        name: "",
        phone: "",
        email: "",
        role: "staff",
        outletId: "",
        responsibility: "",
      });
      setNewPerms([...DEFAULT_STAFF_PERMISSIONS]);

      loadMembers();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  };

  const savePermission = async (member, permissions) => {
    const current = Array.isArray(member.permissions) ? member.permissions : [];

    setMembers((list) =>
      list.map((m) => (m.id === member.id ? { ...m, permissions } : m)),
    );

    try {
      const res = await fetch(`/api/business/team/${member.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ permissions }),
      });

      if (!res.ok) {
        const payload = await res.json();
        throw new Error(payload.error || "Failed to save permissions");
      }
    } catch (error) {
      toast.error(error.message);

      setMembers((list) =>
        list.map((m) =>
          m.id === member.id ? { ...m, permissions: current } : m,
        ),
      );
    }
  };

  const openEdit = (member) => {
    setEditForm({
      name: member.name || "",
      phone: member.phone || "",
      email: member.email || "",
      role: member.role,
      outletId: member.outletId || "",
      responsibility: member.responsibility || "",
      commissionRate: member.commissionRate ?? "",
      managerCommissionRate: member.managerCommissionRate ?? "",
    });

    setEditPerms(
      Array.isArray(member.permissions)
        ? [...member.permissions]
        : [...DEFAULT_STAFF_PERMISSIONS],
    );

    setEditFor(member);
  };

  const saveEdit = async () => {
    if (!editFor) return;

    if (!editForm.name?.trim()) {
      toast.error("Please enter the member name");
      return;
    }

    if (
      editForm.role !== editFor.role &&
      !(await confirm({
        title: "Change this role?",
        message:
          editForm.role === "manager"
            ? "Managers get full access to every feature (except team management)."
            : "They'll keep their granted permissions (or default Orders access if none).",
        confirmText: "Change role",
        destructive: false,
      }))
    ) {
      return;
    }

    setSavingEdit(true);

    try {
      const res = await fetch(`/api/business/team/${editFor.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          name: editForm.name.trim(),
          phone: editForm.phone.trim() || undefined,
          email: editForm.email.trim() || undefined,
          role: editForm.role,
          outletId: editForm.outletId || undefined,
          responsibility: editForm.responsibility.trim() || undefined,
          commissionRate: editForm.commissionRate === "" ? null : Number(editForm.commissionRate),
          ...(editForm.role === "manager"
            ? { managerCommissionRate: editForm.managerCommissionRate === "" ? null : Number(editForm.managerCommissionRate) }
            : {}),
          permissions: editForm.role === "manager" ? [] : editPerms,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to save");

      toast.success("Member updated");
      setEditFor(null);
      loadMembers();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleActive = async (member) => {
    const next = !member.isActive;

    try {
      const res = await fetch(`/api/business/team/${member.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ isActive: next }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(next ? "Account activated" : "Account deactivated");
      loadMembers();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const removeMember = async (member) => {
    if (
      !(await confirm({
        title: "Remove this team member?",
        message: `${
          member.name || member.phone
        }'s shifts and attendance will be deleted. Prefer deactivating to keep history.`,
        confirmText: "Remove member",
      }))
    ) {
      return false;
    }

    try {
      const res = await fetch(`/api/business/team/${member.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Member removed");
      loadMembers();
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    }
  };

  return {
    members,
    outlets,
    showAdd,
    setShowAdd,
    adding,
    form,
    setForm,
    newPerms,
    setNewPerms,
    editFor,
    setEditFor,
    editForm,
    setEditForm,
    editPerms,
    setEditPerms,
    savingEdit,
    loadMembers,
    addMember,
    openEdit,
    saveEdit,
    toggleActive,
    removeMember,
  };
}
