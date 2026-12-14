"use client";

import { Package } from "lucide-react";
import { ICONS } from "../icons";

export function CatalogPreview({ preview }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {preview.rows.map(
        ([name, description, value, icon], index) => {
          const ItemIcon = ICONS[icon] || Package;
          const tileStyles = [
            "from-orange-100 to-amber-50 text-primary",
            "from-rose-100 to-orange-50 text-rose-600",
            "from-sky-100 to-indigo-50 text-sky-600",
          ];

          return (
            <div
              key={name}
              className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm"
            >
              <div
                className={`relative flex h-20 items-center justify-center overflow-hidden bg-gradient-to-br sm:h-28 ${tileStyles[index]}`}
              >
                <span className="absolute -right-3 -top-5 h-16 w-16 rounded-full bg-white/40" />
                <span className="absolute -bottom-5 -left-3 h-14 w-14 rounded-full bg-white/40" />
                <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white/80 shadow-sm">
                  <ItemIcon className="h-5 w-5" />
                </span>
              </div>
              <div className="p-2.5">
                <p className="truncate text-xs font-bold text-slate-800">
                  {name}
                </p>
                <p className="mt-1 truncate text-[10px] text-slate-500">
                  {description}
                </p>
                <p className="mt-2 text-xs font-bold text-primary">
                  {value}
                </p>
              </div>
            </div>
          );
        },
      )}
    </div>
  );
}
