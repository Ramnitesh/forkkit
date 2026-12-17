"use client";

import { useParams } from "next/navigation";

import TenantDetail from "@/components/platform/ui/TenantDetail";

export default function PlatformStoreDetailPage() {
  const { tenantId } = useParams();

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <TenantDetail tenantId={tenantId} />
    </main>
  );
}
