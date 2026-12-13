"use client";

import {
  Search,
  ShoppingBag,
  ArrowRight,
  Sparkles,
  Clock3,
  Heart,
  Check,
} from "lucide-react";

export function StorefrontPreview() {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <span className="text-[9px]">✦</span>
          </span>
          <span className="text-[9px] font-extrabold text-slate-900">
            THE COZY TABLE
          </span>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <span className="hidden text-[8px] sm:inline">
            Home
          </span>
          <span className="hidden text-[8px] sm:inline">
            Menu
          </span>
          <Search className="h-3 w-3" />
          <ShoppingBag className="h-3 w-3" />
        </div>
      </div>

      <div
        className="relative isolate min-h-44 overflow-hidden bg-[#302119] px-3 py-5 text-white sm:min-h-56 sm:px-6 sm:py-7"
        style={{
          backgroundImage:
            "linear-gradient(90deg, rgba(20,14,10,.88) 0%, rgba(32,22,15,.72) 48%, rgba(32,22,15,.18) 100%), repeating-linear-gradient(90deg, transparent 0 42px, rgba(255,230,190,.08) 43px 46px, transparent 47px 76px), linear-gradient(135deg, #806044 0%, #463226 48%, #241b16 100%)",
        }}
      >
        <div className="absolute right-3 top-4 -z-10 h-28 w-28 rounded-t-full border-[5px] border-amber-100/20 bg-gradient-to-b from-amber-200/20 to-orange-950/30 sm:right-10 sm:h-40 sm:w-40" />
        <div className="absolute right-8 top-8 -z-10 h-20 w-20 rounded-t-full border-2 border-amber-100/15 bg-gradient-to-b from-orange-100/15 to-transparent sm:right-16 sm:top-10 sm:h-28 sm:w-28" />
        <div className="absolute bottom-0 right-0 -z-10 h-10 w-1/2 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute bottom-5 right-8 -z-10 h-3 w-28 rounded-full bg-amber-100/25 blur-[1px] sm:right-16 sm:w-40" />
        <div className="absolute bottom-3 right-14 -z-10 h-8 w-2 rounded-full bg-amber-100/20 sm:right-24" />
        <div className="absolute bottom-3 right-28 -z-10 h-8 w-2 rounded-full bg-amber-100/20 sm:right-40" />

        <div className="relative z-10 max-w-[62%] sm:max-w-[55%]">
          <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-primary/30 sm:text-[9px]">
            Fresh from our kitchen
          </p>
          <h4 className="mt-1.5 text-2xl font-extrabold leading-none tracking-tight sm:text-4xl">
            The Cozy Table
          </h4>
          <p className="mt-2 max-w-64 text-[9px] leading-4 text-white/85 sm:text-[10px]">
            Comfort food, baked fresh and made to be shared.
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded-full bg-black/30 px-2 py-1 text-[8px] text-white/90">
              Open today · 9 AM–9 PM
            </span>
            <span className="rounded-full bg-black/30 px-2 py-1 text-[8px] text-white/90">
              Jaipur
            </span>
          </div>
          <span className="mt-3 inline-flex items-center rounded-md bg-orange-700 px-3 py-2 text-[9px] font-bold text-white shadow-md sm:mt-4">
            <ShoppingBag className="mr-1.5 h-3 w-3" />
            Order now
            <ArrowRight className="ml-5 h-3 w-3" />
          </span>
        </div>

        <div className="absolute bottom-5 right-5 flex h-20 w-24 items-end justify-center sm:bottom-7 sm:right-10 sm:h-28 sm:w-36">
          <span className="absolute bottom-3 h-12 w-20 rounded-t-[45%] border border-amber-100/30 bg-gradient-to-b from-amber-200/80 to-orange-700/80 shadow-lg sm:h-16 sm:w-28" />
          <span className="absolute bottom-1 h-3 w-24 rounded-[50%] bg-amber-50 shadow-md sm:w-36" />
          <span className="absolute bottom-4 left-7 h-8 w-8 rounded-full bg-orange-300/90 shadow-inner sm:bottom-5 sm:left-10 sm:h-10 sm:w-10" />
          <span className="absolute bottom-5 right-7 h-6 w-6 rounded-full bg-rose-200/90 shadow-inner sm:bottom-6 sm:right-10 sm:h-8 sm:w-8" />
          <span className="absolute bottom-6 left-12 h-5 w-5 rounded-full bg-green-500/80 sm:bottom-8 sm:left-16" />
        </div>
      </div>

      <div className="relative z-10 mx-2 -mt-2 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-100 bg-white p-2 shadow-lg sm:mx-4 sm:gap-2 sm:p-2.5">
        {[
          [
            Sparkles,
            "Quality first",
            "Freshly made with care",
          ],
          [
            ShoppingBag,
            "Easy ordering",
            "Order your favourites",
          ],
          [
            Clock3,
            "Ready on time",
            "Pickup at your convenience",
          ],
        ].map(([BenefitIcon, title, copy]) => (
          <div
            key={title}
            className="flex min-w-0 items-center gap-1.5 rounded-lg bg-primary/5/60 p-1.5 sm:gap-2 sm:p-2"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-800 text-white sm:h-7 sm:w-7">
              <BenefitIcon className="h-3 w-3" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[8px] font-bold text-slate-800 sm:text-[9px]">
                {title}
              </span>
              <span className="hidden truncate text-[8px] text-slate-500 sm:block">
                {copy}
              </span>
            </span>
          </div>
        ))}
      </div>

      <div className="bg-[#fff8ed] px-3 pb-3 pt-4 sm:px-4 sm:pb-4">
        <div className="mb-2 flex items-end justify-between">
          <div>
            <p className="text-[7px] font-bold uppercase tracking-[0.2em] text-orange-800">
              Made fresh for you
            </p>
            <h5 className="mt-0.5 text-sm font-extrabold text-slate-900 sm:text-base">
              Fresh favourites
            </h5>
          </div>
          <span className="text-[8px] font-semibold text-orange-800">
            View all →
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {[
            [
              "Chocolate cake",
              "₹499",
              "🍰",
              "from-amber-200 via-orange-100 to-rose-100",
            ],
            [
              "Red velvet slice",
              "₹249",
              "🍰",
              "from-rose-200 via-pink-100 to-red-50",
            ],
            [
              "Almond Danish",
              "₹150",
              "🥐",
              "from-yellow-200 via-amber-100 to-orange-50",
            ],
            [
              "Sourdough loaf",
              "₹220",
              "🥖",
              "from-orange-200 via-yellow-100 to-amber-50",
            ],
          ].map(([name, price, food, background]) => (
            <div
              key={name}
              className="min-w-0 overflow-hidden rounded-lg border border-primary/10 bg-white shadow-sm"
            >
              <div
                className={`relative flex h-14 items-center justify-center bg-gradient-to-br text-2xl sm:h-20 sm:text-3xl ${background}`}
              >
                <span aria-hidden="true">{food}</span>
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-rose-500">
                  <Heart className="h-2.5 w-2.5" />
                </span>
              </div>
              <div className="p-1 sm:p-1.5">
                <p className="truncate text-[7px] font-bold text-slate-800 sm:text-[9px]">
                  {name}
                </p>
                <p className="mt-0.5 text-[7px] font-semibold text-slate-600 sm:text-[8px]">
                  {price}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white px-3 py-3 sm:px-4">
        <div className="mb-2 text-center">
          <p className="text-[7px] font-bold uppercase tracking-[0.2em] text-orange-800">
            Find your favourite
          </p>
          <p className="text-xs font-extrabold text-slate-900">
            Explore our menu
          </p>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            ["Cakes", "🍰"],
            ["Pastries", "🥐"],
            ["Breads", "🥖"],
            ["Cookies", "🍪"],
          ].map(([category, food]) => (
            <div
              key={category}
              className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-gradient-to-r from-primary/5 to-primary/5 px-1.5 py-2 sm:gap-2 sm:px-2"
            >
              <span className="text-base sm:text-lg">
                {food}
              </span>
              <span className="truncate text-[8px] font-semibold text-slate-700 sm:text-[9px]">
                {category}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50 py-2 text-[8px] font-medium text-slate-500">
        <Check className="h-3 w-3 text-green-600" />
        Premium storefront · Brand templates · Wishlist ·
        SEO
      </div>
    </div>
  );
}
