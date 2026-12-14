"use client";

import dynamic from "next/dynamic";

export const DownloadMenuQR = dynamic(
  () => import("@/components/ui/download-menu-qr"),
  {
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-lg bg-muted" />,
  },
);

export const DashboardCharts = dynamic(
  () => import("@/components/business/dashboard/dashboard-charts"),
  {
    ssr: false,
    loading: () => <div className="h-56 rounded-lg bg-muted" />,
  },
);
