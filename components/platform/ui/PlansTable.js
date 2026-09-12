"use client";

import { CheckCircle2, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";

import ConfirmDialog from "@/components/ui/confirm-dialog";
import { platformApi } from "./platformApi";

export default function PlansTable({ plans, onAdd, onEdit, onRefresh }) {
  const [deleting, setDeleting] = useState(null);
  const [updating, setUpdating] = useState(null);

  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    plan: null,
  });

  const [alertDialog, setAlertDialog] = useState({
    open: false,
    title: "",
    message: "",
  });

  function closeConfirmDelete() {
    setConfirmDelete({
      open: false,
      plan: null,
    });
  }

  function closeAlertDialog() {
    setAlertDialog({
      open: false,
      title: "",
      message: "",
    });
  }

  function deletePlan(plan) {
    if (plan.id === "plan_free" || plan.slug === "free") {
      setAlertDialog({
        open: true,
        title: "Delete Plan",
        message: "The Free plan cannot be deleted.",
      });
      return;
    }

    setConfirmDelete({
      open: true,
      plan,
    });
  }

  async function handleConfirmDelete() {
    const plan = confirmDelete.plan;

    if (!plan) return;

    closeConfirmDelete();

    try {
      setDeleting(plan.id);

      await platformApi("delete-plan", {
        method: "DELETE",
        body: {
          action: "delete-plan",
          planId: plan.id,
        },
      });

      await onRefresh?.();
    } catch (error) {
      console.error("Delete plan error:", error);

      setAlertDialog({
        open: true,
        title: "Delete Plan",
        message: error?.message || "Failed to delete plan.",
      });
    } finally {
      setDeleting(null);
    }
  }

  async function togglePlan(plan) {
    if (plan.id === "plan_free" || plan.slug === "free") {
      return;
    }

    try {
      setUpdating(plan.id);

      await platformApi("update-plan", {
        method: "PUT",
        body: {
          planId: plan.id,
          active: !plan.active,
        },
      });

      await onRefresh?.();
    } catch (error) {
      console.error("Update plan error:", error);

      setAlertDialog({
        open: true,
        title: "Update Plan",
        message: error?.message || "Failed to update plan.",
      });
    } finally {
      setUpdating(null);
    }
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Subscription Plans
          </h2>

          <p className="text-sm text-slate-500 mt-1">
            Create and manage plans available to your businesses.
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Add Plan
        </button>
      </div>

      {plans.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center">
            <Plus className="h-5 w-5 text-slate-400" />
          </div>

          <h3 className="mt-4 text-base font-semibold text-slate-900">
            No subscription plans found
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Create your first subscription plan to get started.
          </p>

          <button
            type="button"
            onClick={onAdd}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Create your first plan
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const isFree = plan.id === "plan_free" || plan.slug === "free";

            const isUpdating = updating === plan.id;

            const isDeleting = deleting === plan.id;

            return (
              <motion.div
                key={plan.id}
                layout
                className="group bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-lg transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-lg text-slate-900 truncate">
                      {plan.name}
                    </h3>

                    <div className="text-xs text-slate-400 mt-1">
                      {plan.slug}
                    </div>
                  </div>

                  {plan.active ? (
                    <span className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-green-50 text-green-700 font-medium">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-red-50 text-red-700 font-medium">
                      <XCircle className="h-3 w-3" />
                      Inactive
                    </span>
                  )}
                </div>

                <div className="mt-6">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black text-slate-900">
                      ₹{Number(plan.price || 0).toLocaleString("en-IN")}
                    </span>

                    {plan.durationDays ? (
                      <span className="text-sm text-slate-400">
                        / {plan.durationDays} days
                      </span>
                    ) : (
                      <span className="text-sm text-slate-400">/ lifetime</span>
                    )}
                  </div>
                </div>

                <p className="text-sm text-slate-500 mt-4 min-h-[40px]">
                  {plan.description || "No description"}
                </p>

                <div className="mt-5 space-y-2 min-h-[80px]">
                  {(Array.isArray(plan.features) ? plan.features : []).map(
                    (feature, index) => (
                      <div
                        key={`${feature}-${index}`}
                        className="flex items-start gap-2 text-sm text-slate-600"
                      >
                        <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />

                        <span>{feature}</span>
                      </div>
                    ),
                  )}
                </div>

                <div className="mt-6 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(plan)}
                    className="inline-flex items-center justify-center gap-2 h-10 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePlan(plan)}
                    disabled={isFree || isUpdating}
                    className={`inline-flex items-center justify-center gap-2 h-10 rounded-xl text-sm font-medium border ${
                      isFree
                        ? "opacity-50 cursor-not-allowed bg-slate-50"
                        : plan.active
                          ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                          : "border-green-200 text-green-700 hover:bg-green-50"
                    }`}
                  >
                    {isUpdating
                      ? "Updating..."
                      : plan.active
                        ? "Deactivate"
                        : "Activate"}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => deletePlan(plan)}
                  disabled={isFree || isDeleting}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 h-9 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Trash2 className="h-3.5 w-3.5" />

                  {isDeleting
                    ? "Deleting..."
                    : isFree
                      ? "Free plan is protected"
                      : "Delete Plan"}
                </button>
              </motion.div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete.open}
        title="Delete Plan"
        message={
          <>
            Are you sure you want to delete{" "}
            <span className="font-semibold text-red-600">
              "{confirmDelete.plan?.name}"
            </span>
            ? This plan can only be deleted if no subscription is using it.
            <br />
            <span className="font-medium">This action cannot be undone.</span>
          </>
        }
        confirmText="Delete"
        cancelText="Cancel"
        onCancel={closeConfirmDelete}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmDialog
        open={alertDialog.open}
        title={alertDialog.title}
        message={alertDialog.message}
        confirmText="OK"
        cancelText=""
        onCancel={closeAlertDialog}
        onConfirm={closeAlertDialog}
      />
    </div>
  );
}
