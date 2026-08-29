"use client";

import { useCallback, useEffect, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import PlansTable from "@/components/platform/ui/PlansTable";
import PlanModal from "@/components/platform/ui/PlanModal";
import { platformApi } from "@/components/platform/ui/platformApi";

export default function PlatformPlansPage() {
  const [plans, setPlans] = useState([]);

  const [selectedPlan, setSelectedPlan] = useState(null);

  const [planModalOpen, setPlanModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadPlans = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const data = await platformApi("plans");

      setPlans(data.plans || []);
    } catch (err) {
      console.error("Plans load error:", err);

      setError(err?.message || "Unable to load subscription plans.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  function openCreateModal() {
    setSelectedPlan(null);
    setPlanModalOpen(true);
  }

  function openEditModal(plan) {
    setSelectedPlan(plan);
    setPlanModalOpen(true);
  }

  function closeModal() {
    setPlanModalOpen(false);
    setSelectedPlan(null);
  }

  if (loading) {
    return <LoadingState cards={3} />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Subscription Plans"
        description="Create and manage plans available to businesses"
        onRefresh={() => loadPlans(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <PlansTable
        plans={plans}
        onAdd={openCreateModal}
        onEdit={openEditModal}
        onRefresh={() => loadPlans(false)}
      />

      {planModalOpen && (
        <PlanModal
          plan={selectedPlan}
          onClose={closeModal}
          onRefresh={() => loadPlans(false)}
        />
      )}
    </main>
  );
}
