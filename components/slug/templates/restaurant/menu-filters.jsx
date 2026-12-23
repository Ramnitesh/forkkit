"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, SquareDot } from "lucide-react";
import { getReadableTextColor } from "@/lib/utils";
import { CategoryOption, CategoryPill } from "./category-controls";

/* Sticky bar with the category picker and the veg / non-veg switch. */
export default function MenuFilters({
  t,
  categories,
  activeCat,
  activeCategory,
  dietFilter,
  setDietFilter,
  mobileCategoryOpen,
  setMobileCategoryOpen,
  scrollToCat,
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-6 border-y border-slate-200 px-4 py-3 md:-mx-6 md:px-6"
      style={{ backgroundColor: t.accentColor || t.primaryColor }}
    >
      <div className="flex items-center gap-2">
        {/* MOBILE CATEGORY */}

        <div className="relative min-w-0 flex-1 md:hidden">
          <button
            type="button"
            onClick={() => setMobileCategoryOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold shadow-sm"
            style={{
              borderColor: mobileCategoryOpen
                ? getReadableTextColor(t.primaryColor, "#ffffff")
                : "#e2e8f0",
            }}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span>{activeCategory.icon}</span>

              <span
                className="truncate"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                {activeCategory.name}
              </span>
            </span>

            <ChevronDown
              className={`h-4 w-4 transition-transform ${mobileCategoryOpen ? "rotate-180" : ""}`}
            />
          </button>

          <AnimatePresence>
            {mobileCategoryOpen && (
              <motion.div
                initial={{
                  opacity: 0,
                  y: -5,
                  scale: 0.98,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                }}
                exit={{
                  opacity: 0,
                  y: -5,
                  scale: 0.98,
                }}
                className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
              >
                <CategoryOption
                  active={activeCat === "all"}
                  icon="🍽️"
                  name="All"
                  primaryColor={t.primaryColor}
                  onClick={() => scrollToCat("all")}
                />

                {categories.map((c) => (
                  <CategoryOption
                    key={c.id}
                    active={activeCat === c.id}
                    icon={c.icon}
                    name={c.name}
                    primaryColor={t.primaryColor}
                    onClick={() => scrollToCat(c.id)}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* DESKTOP CATEGORIES */}

        <div className="hidden min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar md:flex">
          <CategoryPill
            active={activeCat === "all"}
            icon="🍽️"
            name="All"
            primaryColor={t.primaryColor}
            onClick={() => scrollToCat("all")}
          />

          {categories.map((c) => (
            <CategoryPill
              key={c.id}
              active={activeCat === c.id}
              icon={c.icon}
              name={c.name}
              primaryColor={t.primaryColor}
              onClick={() => scrollToCat(c.id)}
            />
          ))}
        </div>

        {/* DIET */}

        <div className="shrink-0">
          <div className="relative flex h-9 w-[108px] items-center overflow-hidden rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <div
              className="absolute bottom-1 top-1 w-[32px] rounded-full shadow-sm transition-all duration-300"
              style={{
                left:
                  dietFilter === "all"
                    ? "4px"
                    : dietFilter === "veg"
                      ? "38px"
                      : "72px",
                backgroundColor: "#f8fafc",
              }}
            />

            <button
              type="button"
              onClick={() => setDietFilter("all")}
              className="relative z-10 flex h-full flex-1 items-center justify-center text-[10px] font-bold"
              style={{
                color:
                  dietFilter === "all"
                    ? getReadableTextColor(t.primaryColor, "#ffffff")
                    : "#64748b",
              }}
            >
              All
            </button>

            <button
              type="button"
              onClick={() => setDietFilter("veg")}
              className="relative z-10 flex h-full flex-1 items-center justify-center"
              aria-label="Vegetarian"
            >
              <SquareDot
                className={`h-5 w-5 stroke-[4] ${dietFilter === "veg" ? "text-green-500" : "text-green-200"}`}
              />
            </button>

            <button
              type="button"
              onClick={() => setDietFilter("nonveg")}
              className="relative z-10 flex h-full flex-1 items-center justify-center"
              aria-label="Non-vegetarian"
            >
              <SquareDot
                className={`h-5 w-5 stroke-[4] ${dietFilter === "nonveg" ? "text-red-500" : "text-red-200"}`}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
