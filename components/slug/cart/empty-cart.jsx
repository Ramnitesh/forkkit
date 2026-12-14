"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { getTenantUrl } from "@/lib/business/navigation";
import { Button } from "@/components/ui/button";

export function EmptyCart({ isSalon, slug, tenant }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      <ShoppingBag className="mx-auto h-12 w-12 text-slate-300" />

      <p className="mt-4 text-slate-500">
        {isSalon ? "No services selected" : "Your cart is empty"}
      </p>

      <Link href={slug ? getTenantUrl(slug, "/") : "/"}>
        <Button
          className="mt-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-900 hover:bg-slate-100"
          disabled={!tenant}
        >
          {isSalon ? "Browse services" : "Browse menu"}
        </Button>
      </Link>
    </section>
  );
}
