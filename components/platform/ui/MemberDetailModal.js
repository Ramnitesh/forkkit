"use client";

import { useState, useEffect, useCallback } from "react";
import { Modal } from "./Modal";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function MemberDetailModal({ open, onClose, member, plan }) {
  const [loading, setLoading] = useState(false);
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [error, setError] = useState("");

  const format = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

  const loadUsage = useCallback(async (membershipId) => {
    setUsageLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch(
        `/api/business/membership/usage?membershipId=${membershipId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Failed to load usage");
      setUsage(payload);
    } catch (err) {
      setError(err.message || "Failed to load usage");
    } finally {
      setUsageLoading(false);
    }
  }, []);

  useEffect(() => {
    if (member && member.id) {
      loadUsage(member.id);
    }
  }, [member?.id, loadUsage]);

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-2xl p-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p className="text-lg text-slate-500">Loading member details...</p>
        </div>
      </div>
    );
  }

  if (!member) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-2xl p-8 text-center">
          <p className="text-red-600">Member not found</p>
          <button
            onClick={onClose}
            className="mt-4 px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const status = member.status || "active";
  const isActive = status === "active";
  const customerName = member.customerName || "-";
  const customerPhone = member.customerPhone || "-";
  const planName = plan?.name || "-";
  const enrolledAt = member.enrolledAt
    ? new Date(member.enrolledAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    : "-";
  const pricePaid = member.pricePaid || 0;
  const discountReceived = member.discountReceived || 0;
  const discountSaved = member.discountSaved || 0;
  const usesCount = member.usesCount || 0;
  const maxUsesPerMembership = member.maxUsesPerMembership || 0;
  const remaining = member.remaining || 0;
  const expiresAt = member.expiresAt
    ? new Date(member.expiresAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    : "No expiry";
  const paymentType = member.paymentType || "-";

  return (
    <Modal onClose={onClose}>
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Member Details
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              {customerName} · {customerPhone}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-9 w-9 rounded-lg text-xl border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            ×
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <Card className="p-4">
            <p className="text-sm text-slate-500">Plan</p>
            <p className="mt-1 font-medium text-slate-900">{planName}</p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Status</p>
            <p
              className={`mt-1 font-medium ${ isActive ? "text-green-600" : "text-red-600" }`}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Enrolled At</p>
            <p className="mt-1 font-medium text-slate-900">{enrolledAt}</p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Payment Type</p>
            <p className="mt-1 font-medium text-slate-900">{paymentType}</p>
          </Card>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <Card className="p-4">
            <p className="text-sm text-slate-500">Price Paid</p>
            <p className="mt-1 font-bold text-slate-900">{format(pricePaid)}</p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Uses</p>
            <p className="mt-1 font-medium text-slate-900">
              {usesCount}{maxUsesPerMembership ? ` of ${maxUsesPerMembership}` : ""}
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Discount Saved</p>
            <p className="mt-1 font-bold text-slate-900">{format(discountSaved)}</p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Remaining</p>
            <p className="mt-1 font-medium text-slate-900">{format(remaining)}</p>
          </Card>

          <Card className="p-4">
            <p className="text-sm text-slate-500">Valid Until</p>
            <p className="mt-1 font-medium text-slate-900">{expiresAt}</p>
          </Card>
        </div>

        <div className="mt-8">
          <h3 className="text-sm font-bold text-slate-600 mb-3">Usage History</h3>
          {usageLoading ? (
            <div className="flex h-12 items-center justify-center">
              <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
            </div>
          ) : usage ? (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs text-slate-500">
                Contributed: {format(usage.membership.contributed)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Credit Used: {format(usage.membership.used)}
              </p>
              <p className="mt-1 text-xs text-green-600">
                Discount Saved: {format(usage.membership.discountSaved)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Remaining: {format(usage.membership.remaining)}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-400">No usage data available</p>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border text-sm font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}