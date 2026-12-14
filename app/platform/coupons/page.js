"use client";

import ErrorAlert from "@/components/common/error-alert";
import DataList from "@/components/common/data-list";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCallback, useEffect, useState } from "react";
import { Eye, Pencil, Ticket, Trash2, Power } from "lucide-react";
import PageHeader from "@/components/common/page-header";
import PageSkeleton from "@/components/common/page-skeleton";
import Modal from "@/components/ui/modal";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import CouponCodeModal from "@/components/platform/ui/CouponCodeModal";
import { platformApi } from "@/components/platform/ui/platformApi";

const initialForm = {
  code: "",
  discountType: "percent",
  discountValue: "",
  maxUses: "",
  expiresAt: "",
};

export default function CouponCodesPage() {
  const [codes, setCodes] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCodes = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await platformApi("coupon-codes");
      setCodes(data.couponCodes || []);
    } catch (err) {
      setError(err?.message || "Unable to load coupon codes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCodes();
  }, [loadCodes]);

  async function createCode(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      await platformApi(null, {
        method: "POST",
        body: {
          action: "create-coupon-code",
          ...form,
          expiresAt: form.expiresAt
            ? new Date(form.expiresAt).toISOString()
            : "",
        },
      });
      setForm(initialForm);
      await loadCodes();
    } catch (err) {
      setError(err?.message || "Unable to create coupon code.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCode(code) {
    try {
      await platformApi(null, {
        method: "POST",
        body: {
          action: "toggle-coupon-code",
          id: code.id,
          active: !code.active,
        },
      });
      await loadCodes();
    } catch (err) {
      setError(err?.message || "Unable to update coupon code.");
    }
  }

  async function deleteCode() {
    if (!pendingDelete) return;

    try {
      setDeleting(true);
      setError("");
      await platformApi(null, {
        method: "POST",
        body: {
          action: "delete-coupon-code",
          id: pendingDelete.id,
        },
      });
      setPendingDelete(null);
      await loadCodes();
    } catch (err) {
      setError(err?.message || "Unable to delete coupon code.");
    } finally {
      setDeleting(false);
    }
  }

  const { pageRows, pagination } = useClientPagination(codes);

  const columns = [
    {
      key: "code",
      header: "Code",
      cell: (code) => <span className="font-mono font-semibold text-foreground">{code.code}</span>,
    },
    {
      key: "discount",
      header: "Discount",
      cell: (code) => (code.discountType === "percent" ? `${code.discountValue}% off` : `₹${code.discountValue} off`),
    },
    { key: "used", header: "Used", cell: (code) => `${code.usedCount}${code.maxUses ? `/${code.maxUses}` : ""}` },
    {
      key: "status",
      header: "Status",
      cell: (code) => <StatusBadge tone={code.active ? "success" : "neutral"}>{code.active ? "Active" : "Inactive"}</StatusBadge>,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (code) => (
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="icon" onClick={() => setViewing(code)} title="View" aria-label={`View ${code.code}`}>
            <Eye className="h-4 w-4" />
          </Button>
          <Button type="button" variant="outline" size="icon" onClick={() => setEditing(code)} title="Edit" aria-label={`Edit ${code.code}`}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button type="button" variant="outline" size="icon" onClick={() => setPendingDelete(code)} title="Delete" aria-label={`Delete ${code.code}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => toggleCode(code)}>
            {code.active ? "Deactivate" : "Activate"}
          </Button>
        </div>
      ),
    },
  ];

  if (loading && !codes.length) return <PageSkeleton cards={3} />;

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Coupon Codes"
        description="Create instant discounts for subscription checkout"
        onRefresh={loadCodes}
        refreshing={loading}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <AsyncSubmitForm
          onSubmit={createCode}
          className="rounded-xl border bg-card p-5 shadow-sm"
        >
          <h2 className="text-lg font-semibold">Create code</h2>
          <div className="mt-4 space-y-3">
            <FormField label="Code" htmlFor="new-code">
              <Input id="new-code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="WELCOME20" />
            </FormField>
            <SelectField
              form
              label="Discount type"
              value={form.discountType}
              onChange={(discountType) => setForm({ ...form, discountType })}
              options={[["percent", "Percentage discount"], ["fixed", "Fixed INR discount"]]}
            />
            <FormField label="Discount value" htmlFor="new-value">
              <Input id="new-value" required type="number" min="0.01" step="0.01" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} />
            </FormField>
            <FormField label="Max uses (optional)" htmlFor="new-max">
              <Input id="new-max" type="number" min="1" step="1" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} />
            </FormField>
            <FormField label="Expires at (optional)" htmlFor="new-expiry">
              <Input id="new-expiry" type="datetime-local" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
            </FormField>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Creating..." : "Create coupon code"}
            </Button>
          </div>
        </AsyncSubmitForm>

        <div className="min-w-0">
          <DataList
            columns={columns}
            rows={pageRows}
            rowActions={(code) => [
              { label: "View", icon: Eye, onSelect: () => setViewing(code) },
              { label: "Edit", icon: Pencil, onSelect: () => setEditing(code) },
              { label: code.active ? "Deactivate" : "Activate", icon: Power, onSelect: () => toggleCode(code) },
              { label: "Delete", icon: Trash2, onSelect: () => setPendingDelete(code), destructive: true },
            ]}
            pagination={pagination}
            itemLabel="codes"
            empty={{ icon: Ticket, title: "No coupon codes yet", description: "Codes you create appear here." }}
          />
        </div>
      </div>

      {viewing && (
        <CouponCodeModal
          couponCode={viewing}
          mode="view"
          onClose={() => setViewing(null)}
          onRefresh={async () => {
            await loadCodes();
            setViewing(null);
          }}
          onDelete={(code) => {
            setViewing(null);
            setPendingDelete(code);
          }}
        />
      )}

      {editing && (
        <CouponCodeModal
          couponCode={editing}
          mode="edit"
          onClose={() => setEditing(null)}
          onRefresh={loadCodes}
        />
      )}

      {pendingDelete && (
        <Modal
          maxWidth="max-w-md"
          onClose={deleting ? undefined : () => setPendingDelete(null)}
          closeDisabled={deleting}
          title="Delete coupon code?"
          onCancel={() => setPendingDelete(null)}
          onSave={deleteCode}
          saving={deleting}
          saveLabel="Delete"
        >
          <p className="text-sm text-muted-foreground">
            <span className="font-mono font-semibold text-foreground">
              {pendingDelete.code}
            </span>{" "}
            will be removed permanently. Existing payments that used it are not
            affected.
          </p>
        </Modal>
      )}
    </main>
  );
}
