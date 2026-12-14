import { Clock3, ShoppingBag, Check, X, Sparkles } from "lucide-react";
import { FEATURE_CATEGORIES } from "./catalog";

/* Colours and the status badge for one card. */
export function getCardStyles({ feature, isPending, isSelected, isActive }) {
  const cardCategory = FEATURE_CATEGORIES.find((category) =>
    category.featureKeys?.includes(feature.key),
  )?.key;

  const cardPalette = {
    storefront: {
      artwork: "border-slate-200 bg-slate-50",
      hover: "hover:border-slate-300",
      free: "text-slate-700",
      icon: "bg-gradient-to-br from-amber-100 to-orange-50 text-primary",
    },
    customers: {
      artwork: "border-purple-100 bg-purple-50/60",
      hover: "hover:border-purple-200",
      free: "text-purple-800",
      icon: "bg-gradient-to-br from-purple-100 to-violet-50 text-primary",
    },
    sales: {
      artwork: "border-blue-100 bg-blue-50/60",
      hover: "hover:border-blue-200",
      free: "text-blue-800",
      icon: "bg-gradient-to-br from-blue-100 to-sky-50 text-blue-700",
    },
    operations: {
      artwork: "border-teal-100 bg-teal-50/50",
      hover: "hover:border-teal-200",
      free: "text-teal-800",
      icon: "bg-gradient-to-br from-teal-100 to-emerald-50 text-teal-700",
    },
  }[cardCategory] || {
    artwork: "border-slate-100 bg-slate-50",
    hover: "hover:border-slate-300",
    free: "text-slate-700",
    icon: "bg-slate-100 text-slate-700",
  };

  const statusPalette = isPending
    ? {
        card: "border-amber-300 bg-amber-50/60",
        icon: "bg-amber-500 text-white",
        detail:
          "text-amber-800 hover:text-amber-950 focus-visible:ring-amber-400",
      }
    : isSelected
      ? {
          card: "border-primary/30 bg-primary/5/60",
          icon: "bg-primary text-white",
          detail:
            "text-orange-800 hover:text-orange-950 focus-visible:ring-primary",
        }
      : isActive
        ? {
            card: "border-emerald-300 bg-emerald-50/70 before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-emerald-500 before:content-['']",
            icon: "bg-emerald-600 text-white",
            detail:
              "text-emerald-800 hover:text-emerald-950 focus-visible:ring-emerald-500",
          }
        : {
            card: "border-slate-200 bg-white",
            icon: cardPalette.icon,
            detail:
              "text-slate-700 hover:text-slate-950 focus-visible:ring-slate-400",
          };

  const statusMeta = isPending
    ? {
        label: "Awaiting confirmation",
        badge:
          "border-amber-200 bg-amber-100 text-amber-900",
        accent: "from-amber-400 to-amber-600",
        Icon: Clock3,
      }
    : isSelected
      ? {
          label: isActive
            ? "Renewal in request"
            : "Added · payment due",
          badge:
            "border-primary/20 bg-primary/10 text-orange-900",
          accent: "from-orange-400 to-orange-600",
          Icon: ShoppingBag,
        }
      : isActive
        ? {
            label: "Active",
            badge:
              "border-emerald-300 bg-emerald-100 text-emerald-900",
            accent: "from-emerald-400 to-emerald-600",
            Icon: Check,
          }
        : feature.state === "expired"
          ? {
              label: "Expired",
              badge:
                "border-neutral-300 bg-neutral-200 text-neutral-800",
              accent: "from-neutral-300 to-neutral-500",
              Icon: Clock3,
            }
          : feature.state === "deactivated"
            ? {
                label: "Turned off",
                badge:
                  "border-slate-300 bg-slate-200 text-slate-700",
                accent: "from-slate-300 to-slate-500",
                Icon: X,
              }
            : {
                label: "Available to add",
                badge:
                  "border-slate-200 bg-slate-100 text-slate-700",
                accent: "from-slate-300 to-slate-500",
                Icon: Sparkles,
              };

  return { cardPalette, statusPalette, statusMeta };
}
