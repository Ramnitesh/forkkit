"use client";

import { useState } from "react";
import Link from "next/link";
import { Receipt } from "lucide-react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import DateRangeFilter from "@/components/common/date-range-filter";
import { resolveDatePreset } from "@/components/business/orders/date-range";
import { PaymentsReport, SalesReport, StaffReport } from "@/components/business/reports/report-tables";
import { useReport } from "@/components/business/reports/use-report";

function ReportTab({ type, range, Report }) {
  return <Report state={useReport(type, range)} />;
}

export default function BusinessReportsPage() {
  const [range, setRange] = useState(() => ({ key: "thisMonth", ...resolveDatePreset("thisMonth") }));

  return (
    <div className="space-y-4">
      <DateRangeFilter value={range} onChange={setRange} />

      <Tabs defaultValue="sales">
        <TabsList>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="staff">Staff</TabsTrigger>
          <TabsTrigger value="gst">GST</TabsTrigger>
        </TabsList>

        <TabsContent value="sales" className="mt-3">
          <ReportTab type="sales" range={range} Report={SalesReport} />
        </TabsContent>
        <TabsContent value="payments" className="mt-3">
          <ReportTab type="payments" range={range} Report={PaymentsReport} />
        </TabsContent>
        <TabsContent value="staff" className="mt-3">
          <ReportTab type="staff" range={range} Report={StaffReport} />
        </TabsContent>
        <TabsContent value="gst" className="mt-3">
          <Card className="flex items-center gap-3 p-4 text-sm">
            <Receipt className="h-5 w-5 text-primary" />
            <span>
              Monthly GST, the accountant pack and exports are on the{" "}
              <Link href="/business/invoices" className="font-semibold text-primary hover:underline">
                Invoices page
              </Link>
              .
            </span>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
