"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { resolveProductLabel } from "@/lib/storefront-settings";
import {
  LabelChips,
  ProductLabelMarker,
  filterByProductLabel,
} from "@/components/slug/common/product-label";

export default function ServicesPage({ data, slug, businessType = "salon" }) {
  const t = data?.tenant || {};

  const products = Array.isArray(data?.products) ? data.products : [];
  const categories = Array.isArray(data?.categories) ? data.categories : [];

  const template = String(t?.template || businessType || "salon").toLowerCase();

  const isSalon = template === "salon";
  const isSpa = template === "spa";

  const [selectedCategory, setSelectedCategory] = useState("all");
  const [q, setQ] = useState("");

  /* Product-label filter (All + up to two custom labels). */
  const [labelFilter, setLabelFilter] = useState("all");

  const productLabel = resolveProductLabel(t);

  const services = useMemo(() => {
    return products.filter((product) => product.available !== false);
  }, [products]);

  const filteredServices = useMemo(() => {
    const searchTerm = q.trim().toLowerCase();

    return filterByProductLabel(t, services, labelFilter).filter((service) => {
      if (
        searchTerm &&
        !service.name?.toLowerCase().includes(searchTerm) &&
        !service.description?.toLowerCase().includes(searchTerm)
      ) {
        return false;
      }

      if (selectedCategory === "all") {
        return true;
      }

      const categoryId =
        service.categoryId ?? service.category_id ?? service.category?.id ?? "";

      const categoryName =
        service.categoryName ??
        service.category?.name ??
        (typeof service.category === "string" ? service.category : "");

      return (
        String(categoryId) === String(selectedCategory) ||
        String(categoryName).toLowerCase() ===
          String(selectedCategory).toLowerCase()
      );
    });
  }, [services, selectedCategory, labelFilter, t, q]);

  const title = "Our Services";

  const bookingLabel = isSalon || isSpa ? "Book Appointment" : "Book";

  return (
    <main className="min-h-screen bg-neutral-50 pb-12">
      <section className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        <p
          className="text-sm font-bold uppercase tracking-[0.18em]"
          style={{
            color: getReadableTextColor(t.primaryColor || "#111827"),
          }}
        >
          {t.name}
        </p>

        <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
          {title}
        </h1>

        {t.tagline && (
          <p className="mt-4 max-w-2xl text-lg text-neutral-500">{t.tagline}</p>
        )}
      </section>

      {/* =====================================================
          SEARCH

          Same field, spacing and behaviour as the order page so both
          storefronts feel identical.
      ===================================================== */}

      <div className="container relative z-10 max-w-6xl -mt-6 px-4">
        <div className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-xl">
          <Search className="ml-2 h-5 w-5 shrink-0 text-neutral-400" />

          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={
              isSalon || isSpa ? "Search services..." : "Search items..."
            }
            className="border-0 shadow-none focus-visible:ring-0"
          />
        </div>
      </div>

      {productLabel.enabled && (
        <section className="mx-auto max-w-6xl px-4 pt-4">
          <LabelChips
            t={t}
            value={labelFilter}
            onChange={setLabelFilter}
          />
        </section>
      )}

      {categories.length > 0 && (
        <section className="mx-auto mt-4 max-w-6xl px-4">
          <div className="flex gap-2 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 rounded-full px-5 py-3 text-sm font-bold transition ${
                selectedCategory === "all"
                  ? "text-white shadow-sm"
                  : "bg-white text-neutral-700 shadow-sm ring-1 ring-neutral-200"
              }`}
              style={
                selectedCategory === "all"
                  ? {
                      backgroundColor: getReadableTextColor(
                        t.primaryColor || "#111827",
                      ),
                    }
                  : undefined
              }
            >
              ✨ All
            </button>

            {categories.map((category) => {
              const categoryId = String(category.id);
              const active = selectedCategory === categoryId;

              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedCategory(categoryId)}
                  className={`shrink-0 rounded-full px-5 py-3 text-sm font-bold transition ${
                    active
                      ? "text-white shadow-sm"
                      : "bg-white text-neutral-700 shadow-sm ring-1 ring-neutral-200"
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: getReadableTextColor(
                            t.primaryColor || "#111827",
                          ),
                        }
                      : undefined
                  }
                >
                  {category.icon || "✨"} {category.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-4">
        {filteredServices.length === 0 ? (
          <div className="rounded-3xl bg-white p-10 text-center">
            <div className="text-4xl">✨</div>

            <h2 className="mt-4 text-xl font-black">
              {q.trim()
                ? "No matches found"
                : selectedCategory === "all"
                  ? isSalon || isSpa
                    ? "Services coming soon"
                    : "Items coming soon"
                  : "Nothing in this category"}
            </h2>

            <p className="mt-2 text-sm text-neutral-500">
              {q.trim()
                ? "Try a different search or category."
                : selectedCategory === "all"
                  ? `Please contact ${t.name} for more information.`
                  : "Try another category to see more."}
            </p>

            {(selectedCategory !== "all" || q.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  setQ("");
                }}
                className="mt-5 rounded-xl px-5 py-3 text-sm font-bold text-white"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                  color: getReadableColor(t.primaryColor || "#111827"),
                }}
              >
                {q.trim() ? "Clear search" : "View all"}
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredServices.map((service) => {
              const image = service.images?.[0];

              const price = Number(service.discountPrice ?? service.price ?? 0);

              return (
                <article
                  key={service.id}
                  className="group flex overflow-hidden rounded-3xl bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
                >
                  <div className="h-40 w-36 shrink-0 overflow-hidden bg-neutral-100 md:h-48 md:w-44">
                    {image ? (
                      <img
                        src={image}
                        alt={service.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-4xl">
                        ✨
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between p-4 md:p-5">
                    <div>
                      <h2 className="font-black md:text-lg">{service.name}</h2>

                      <div className="mt-1">
                        <ProductLabelMarker t={t} value={service.diet} />
                      </div>

                      {service.description && (
                        <p className="mt-2 line-clamp-3 text-xs leading-5 text-neutral-500">
                          {service.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3">
                      <div className="font-black">
                        ₹{price.toLocaleString("en-IN")}
                      </div>
                      <Link
                        href={`${getTenantUrl(
                          slug,
                          "/booking",
                        )}?serviceId=${encodeURIComponent(service.id)}`}
                        className="flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white"
                        style={{
                          backgroundColor: getReadableTextColor(
                            t.primaryColor || "#111827",
                          ),
                        }}
                      >
                        {bookingLabel}

                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-12">
        <div
          className="rounded-3xl p-7 text-white md:p-10"
          style={{
            backgroundColor: getReadableTextColor(t.primaryColor || "#111827"),
          }}
        >
          <h2 className="text-2xl font-black md:text-3xl">
            {isSalon || isSpa ? "Ready to book?" : "Ready to visit?"}
          </h2>

          <p className="mt-2 max-w-xl text-sm text-white/70">
            {isSalon || isSpa
              ? "Choose a convenient time and let our team take care of the rest."
              : "Choose a convenient time for your visit."}
          </p>

          <Link
            href={getTenantUrl(slug, "/booking")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold"
            style={{
              color: getReadableTextColor(t.primaryColor || "#111827"),
            }}
          >
            <CalendarDays className="h-4 w-4" />
            {isSalon || isSpa ? "Book Appointment" : "Book"}
          </Link>
        </div>
      </section>
    </main>
  );
}
