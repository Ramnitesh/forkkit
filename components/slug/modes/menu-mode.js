"use client";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { LabelChips } from "@/components/slug/common/product-label";
import { getReadableTextColor } from "@/lib/utils";
import { CategorySection } from "@/components/slug/modes/menu/category-section";
import { useMenuBook } from "@/components/slug/modes/menu/use-menu-book";

export default function MenuMode({
  data,
  slug,
  storefrontMode,
  q,
  setActiveCat,
  dietFilter,
  setDietFilter,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
  t,
}) {
  const {
    diaryRef,
    currentPage,
    soundEnabled,
    productLabel,
    typeMode,
    pages,
    unlockAudio,
    scrollToPage,
    nextPage,
    previousPage,
    handleTouchStart,
    handleTouchEnd,
    handleWheel,
    handleDiaryScroll,
  } = useMenuBook({ data, q, dietFilter, t });

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className="min-h-screen overflow-hidden"
      style={{
        background:
          "linear-gradient(135deg,#e8ddcc 0%,#f8f2e8 50%,#e6d9c5 100%)",
      }}
      onPointerDownCapture={unlockAudio}
      onClickCapture={unlockAudio}
    >
      <div
        className={[
          "container mx-auto",
          "px-[clamp(8px,1vw,16px)]",
          "py-[clamp(8px,1.2vw,20px)]",
        ].join(" ")}
      >
        <div className="relative">
          {/* PAGE SHADOW */}

          <div
            className={[
              "pointer-events-none absolute",
              "-bottom-4 left-[clamp(8px,1vw,12px)]",
              "right-[clamp(8px,1vw,12px)]",
              "h-7 rounded-full",
              "bg-black/20 blur-lg",
            ].join(" ")}
          />

          {/* =================================================
              DIARY PAGES
          ================================================= */}

          <div
            ref={diaryRef}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onWheel={handleWheel}
            onScroll={handleDiaryScroll}
            className={[
              "relative flex w-full",
              "overflow-x-auto",
              "snap-x snap-mandatory",
              "scroll-smooth",
              "no-scrollbar",
            ].join(" ")}
            style={{
              overscrollBehaviorX: "contain",
              WebkitOverflowScrolling: "touch",
              touchAction: "pan-x pan-y",
              scrollbarWidth: "none",
            }}
          >
            {!pages.length ? (
              <div className="w-full shrink-0 snap-center">
                <div
                  className={[
                    "relative min-h-[620px]",
                    "overflow-hidden",
                    "rounded-2xl",
                    "border border-[#d5c5ad]",
                    "bg-[#fffdf7]",
                    "shadow-[0_12px_35px_rgba(70,50,25,0.15)]",
                  ].join(" ")}
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-[0.16]"
                    style={{
                      backgroundImage:
                        "radial-gradient(#8f7b60 .55px,transparent .55px)",
                      backgroundSize: "9px 9px",
                    }}
                  />

                  <div className="pointer-events-none absolute inset-y-0 left-8 w-px bg-red-200/70 sm:left-14" />

                  <div className="flex min-h-[620px] items-center justify-center px-8 text-center">
                    <div>
                      <div className="text-[clamp(32px,4vw,50px)]">🍽️</div>

                      <h2
                        className={[
                          "mt-3 font-serif font-bold text-neutral-800",
                          "text-[clamp(17px,1.7vw,24px)]",
                        ].join(" ")}
                      >
                        No items found
                      </h2>

                      <p
                        className={[
                          "mt-1.5 text-neutral-500",
                          "text-[clamp(9px,0.8vw,12px)]",
                        ].join(" ")}
                      >
                        Try another search or filter.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              pages.map((page, pageIndex) => (
                <div
                  key={`page-${pageIndex}`}
                  className="w-full shrink-0 snap-center"
                >
                  <div
                    className={[
                      "relative flex h-full",
                      "min-h-[680px]",
                      "flex-col",
                      "overflow-hidden",
                      "rounded-2xl",
                      "border border-[#d5c5ad]",
                      "bg-[#fffdf7]",
                      "shadow-[0_12px_35px_rgba(70,50,25,0.15)]",
                    ].join(" ")}
                  >
                    {/* PAPER TEXTURE */}

                    <div
                      className="pointer-events-none absolute inset-0 opacity-[0.14]"
                      style={{
                        backgroundImage:
                          "radial-gradient(#8f7b60 .55px,transparent .55px)",
                        backgroundSize: "9px 9px",
                      }}
                    />

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/50 via-transparent to-[#e7dccd]/30" />

                    {/* BOOK SHADOW */}

                    <div className="pointer-events-none absolute inset-y-0 left-0 w-[clamp(20px,2.5vw,45px)] bg-gradient-to-r from-black/[0.09] to-transparent" />

                    {/* RED NOTEBOOK LINE */}

                    <div className="pointer-events-none absolute inset-y-0 left-[clamp(20px,2.5vw,45px)] w-px bg-red-200/75" />

                    {/* =================================================
                        PAGE CONTENT
                    ================================================= */}

                    <div
                      className={[
                        "relative flex flex-1 flex-col",
                        "px-[clamp(12px,2vw,28px)]",
                        "py-[clamp(14px,2vw,28px)]",
                        "pl-[clamp(30px,4vw,62px)]",
                      ].join(" ")}
                    >
                      {/* HEADER */}

                      <div
                        className={[
                          "text-center",
                          "mb-[clamp(12px,1.8vw,24px)]",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "uppercase",
                            "tracking-[0.35em]",
                            "text-[#999087]",
                            "text-[clamp(6px,0.65vw,10px)]",
                          ].join(" ")}
                        >
                          {t?.name || "MENU"}
                        </div>

                        <h2
                          className={[
                            "mt-1",
                            "font-serif font-semibold",
                            "tracking-[0.14em]",
                            "text-[#383431]",
                            "text-[clamp(21px,2.4vw,31px)]",
                          ].join(" ")}
                        >
                          MENU
                        </h2>

                        <div
                          className={[
                            "mx-auto mt-[clamp(6px,0.8vw,11px)]",
                            "flex max-w-[140px]",
                            "items-center justify-center",
                            "gap-[clamp(4px,0.6vw,8px)]",
                          ].join(" ")}
                        >
                          <div
                            className="h-px flex-1"
                            style={{
                              background: getReadableTextColor(
                                t?.accentColor || "#d4c4ae",
                                "#fffdf7",
                              ),
                            }}
                          />

                          <span
                            style={{
                              color: getReadableTextColor(
                                t?.accentColor || "#d4c4ae",
                                "#fffdf7",
                              ),
                            }}
                            className="text-[clamp(6px,0.6vw,9px)]"
                          >
                            ✦
                          </span>

                          <div
                            className="h-px flex-1"
                            style={{
                              background: getReadableTextColor(
                                t?.accentColor || "#d4c4ae",
                                "#fffdf7",
                              ),
                            }}
                          />
                        </div>
                      </div>

                      {/* =================================================
                          TWO COLUMN CATEGORY LAYOUT
                      ================================================= */}

                      <div
                        className={[
                          "grid grid-cols-2",
                          "gap-[clamp(7px,1.2vw,20px)]",
                          "md:items-start",
                          "md:gap-x-[clamp(12px,2vw,32px)]",
                        ].join(" ")}
                      >
                        {/* LEFT COLUMN */}

                        <div
                          className={[
                            "flex flex-col",
                            "gap-[clamp(8px,1.2vw,20px)]",
                          ].join(" ")}
                        >
                          {page.left.map((category, categoryIndex) => (
                            <CategorySection
                              key={category.id}
                              typeMode={typeMode}
                              productLabel={productLabel}
                              category={category}
                              categoryIndex={categoryIndex}
                              slug={slug}
                              t={t}
                              items={items}
                              cartCounts={cartCounts}
                              quickAdd={quickAdd}
                              removeItem={removeItem}
                              updateQty={updateQty}
                            />
                          ))}
                        </div>

                        {/* RIGHT COLUMN */}

                        <div
                          className={[
                            "flex flex-col",
                            "gap-[clamp(8px,1.2vw,20px)]",
                          ].join(" ")}
                        >
                          {page.right.map((category, categoryIndex) => (
                            <CategorySection
                              key={category.id}
                              typeMode={typeMode}
                              productLabel={productLabel}
                              category={category}
                              categoryIndex={categoryIndex}
                              slug={slug}
                              t={t}
                              items={items}
                              cartCounts={cartCounts}
                              quickAdd={quickAdd}
                              removeItem={removeItem}
                              updateQty={updateQty}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* =================================================
                        PAGE FOOTER
                    ================================================= */}

                    <div
                      className={[
                        "text-center",
                        "mb-[clamp(8px,1vw,14px)]",
                      ].join(" ")}
                    >
                      <div
                        className={[
                          "flex items-center justify-center",
                          "gap-[clamp(5px,0.7vw,9px)]",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "h-px",
                            "w-[clamp(25px,4vw,50px)]",
                            "bg-[#d5c6b2]",
                          ].join(" ")}
                        />

                        <span className="text-[clamp(6px,0.6vw,8px)] text-[#b5a38c]">
                          ✦
                        </span>

                        <div
                          className={[
                            "h-px",
                            "w-[clamp(25px,4vw,50px)]",
                            "bg-[#d5c6b2]",
                          ].join(" ")}
                        />
                      </div>

                      <div
                        className={[
                          "mt-1.5 uppercase",
                          "tracking-[0.2em]",
                          "text-[#aaa198]",
                          "text-[clamp(6px,0.55vw,8px)]",
                        ].join(" ")}
                      >
                        Page {pageIndex + 1} of {pages.length}
                      </div>

                      <div
                        className={[
                          "mt-1 font-serif italic text-[#aaa198]",
                          "text-[clamp(7px,0.65vw,10px)]",
                        ].join(" ")}
                      >
                        {t?.tagline || "Made with love ❤️"}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* =================================================
              PAGE NAVIGATION
          ================================================= */}

          {pages.length > 1 && (
            <div
              className={[
                "flex items-center justify-center",
                "gap-[clamp(7px,1vw,12px)]",
                "mt-[clamp(7px,1vw,14px)]",
              ].join(" ")}
            >
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={currentPage <= 0}
                onClick={previousPage}
                className={[
                  "rounded-full",
                  "border-[#cdbda5]",
                  "bg-[#fffdf7]",
                  "shadow-sm",
                  "h-[clamp(29px,2.6vw,36px)]",
                  "w-[clamp(29px,2.6vw,36px)]",
                ].join(" ")}
                aria-label="Previous menu page"
              >
                <ChevronLeft
                  className={[
                    "h-[clamp(12px,1.2vw,17px)]",
                    "w-[clamp(12px,1.2vw,17px)]",
                  ].join(" ")}
                />
              </Button>

              <div
                className={[
                  "flex items-center",
                  "gap-[clamp(3px,0.45vw,6px)]",
                ].join(" ")}
              >
                {pages.map((_page, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => scrollToPage(index, true)}
                    aria-label={`Go to menu page ${index + 1}`}
                    className={[
                      "h-1.5 rounded-full transition-all",
                      index === currentPage
                        ? "w-[clamp(17px,1.8vw,24px)]"
                        : "w-1.5 bg-[#b9a991]",
                    ].join(" ")}
                    style={
                      index === currentPage
                        ? {
                            background: getReadableTextColor(
                              t.primaryColor,
                              "#f8f2e8",
                            ),
                          }
                        : {}
                    }
                  />
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={currentPage >= pages.length - 1}
                onClick={nextPage}
                className={[
                  "rounded-full",
                  "border-[#cdbda5]",
                  "bg-[#fffdf7]",
                  "shadow-sm",
                  "h-[clamp(29px,2.6vw,36px)]",
                  "w-[clamp(29px,2.6vw,36px)]",
                ].join(" ")}
                aria-label="Next menu page"
              >
                <ChevronRight
                  className={[
                    "h-[clamp(12px,1.2vw,17px)]",
                    "w-[clamp(12px,1.2vw,17px)]",
                  ].join(" ")}
                />
              </Button>
            </div>
          )}

          {/* =================================================
              SWIPE HINT
          ================================================= */}

          {soundEnabled && pages.length > 1 && (
            <p
              className={[
                "text-center text-neutral-500",
                "mt-[clamp(6px,0.7vw,11px)]",
                "text-[clamp(6px,0.6vw,9px)]",
              ].join(" ")}
            >
              ↔ Swipe left or right to turn the menu page
            </p>
          )}
        </div>
      </div>

      {/* =====================================================
          LABEL FILTER + DIET LEGEND
      ===================================================== */}

      {typeMode && (
        <div
          className={[
            "mx-auto max-w-3xl",
            "px-[clamp(10px,1.5vw,16px)]",
            "pt-[clamp(4px,0.6vw,8px)]",
          ].join(" ")}
        >
          <LabelChips
            t={t}
            value={dietFilter}
            onChange={setDietFilter}
            className="justify-center"
          />
        </div>
      )}

      {typeMode === "diet" && (
        <div
          className={[
            "mx-auto max-w-3xl",
            "px-[clamp(10px,1.5vw,16px)]",
            "pb-[clamp(10px,1.4vw,20px)]",
          ].join(" ")}
        >
          <div
            className={[
              "flex flex-wrap items-center justify-center",
              "gap-x-[clamp(8px,1.4vw,15px)]",
              "gap-y-1",
              "text-neutral-500",
              "text-[clamp(6px,0.58vw,9px)]",
            ].join(" ")}
          >
            <span className="flex items-center gap-1">
              <DietSymbol diet="veg" title={productLabel.labels[0]} />
              Indicates {productLabel.labels[0]}
            </span>

            <span className="flex items-center gap-1">
              <DietSymbol diet="nonveg" title={productLabel.labels[1]} />
              Indicates {productLabel.labels[1]}
            </span>
          </div>

          <p
            className={[
              "mt-2 text-center text-neutral-400",
              "text-[clamp(6px,0.55vw,8px)]",
            ].join(" ")}
          >
            *Government taxes as applicable.
          </p>

          <p
            className={[
              "mt-0.5 text-center text-neutral-400",
              "text-[clamp(6px,0.55vw,8px)]",
            ].join(" ")}
          >
            *Please alert your server if you have any food allergies or special
            dietary requirements.
          </p>
        </div>
      )}
    </div>
  );
}
