"use client";

import { BackLink } from "@/components/common/back-link";
import { getTenantUrl } from "@/lib/business/navigation";

export function CheckoutHeader({ slug, isSalon, brandSolidStyle }) {
  return (
    <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <BackLink href={slug ? getTenantUrl(slug, "/") : "/"}>
          {isSalon ? "Salon" : "Continue shopping"}
        </BackLink>

        <h3 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 sm:text-xl">
          {isSalon ? "Book your appointment" : "Checkout & delivery"}
        </h3>
      </div>

      <nav
        aria-label="Checkout progress"
        className="hidden items-center gap-4 text-xs font-semibold md:flex"
      >
        <span className="flex items-center gap-2 text-slate-400">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] text-slate-500">
            ✓
          </span>
          Cart
        </span>
        <span className="text-slate-300">/</span>
        <span className="flex items-center gap-2 text-slate-900">
          <span
            className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
            style={brandSolidStyle}
          >
            2
          </span>
          Checkout &amp; Delivery
        </span>
        <span className="text-slate-300">/</span>
        <span className="flex items-center gap-2 text-slate-400">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] text-slate-400">
            3
          </span>
          Confirmation
        </span>
      </nav>
    </div>
  );
}
