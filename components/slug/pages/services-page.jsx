"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";

import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

export default function ServicesPage({ data, slug, businessType = "salon" }) {
  const t = data?.tenant || {};

  const products = Array.isArray(data?.products) ? data.products : [];
  const categories = Array.isArray(data?.categories) ? data.categories : [];

  const template = String(t?.template || businessType || "salon").toLowerCase();

  const isSalon = template === "salon";
  const isSpa = template === "spa";

  const [selectedCategory, setSelectedCategory] = useState("all");

  const services = useMemo(() => {
    return products.filter((product) => product.available !== false);
  }, [products]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === "all") {
      return services;
    }

    return services.filter((service) => {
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
  }, [services, selectedCategory]);

  const title = "Our Services";

  const bookingLabel = isSalon || isSpa ? "Book Appointment" : "Book";

  return (
    <main className="min-h-screen bg-neutral-50 pb-28 md:pb-12">
      <header className="sticky top-0 z-50 border-b bg-white/95 backdrop-blur md:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link
            href={getTenantUrl(slug, "")}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="h-5 w-5" />

            <span className="text-sm font-black">{t.name}</span>
          </Link>

          <Link
            href={getTenantUrl(slug, "/booking")}
            className="hidden items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white md:flex"
            style={{
              backgroundColor: getReadableTextColor(
                t.primaryColor || "#111827",
              ),
            }}
          >
            <CalendarDays className="h-4 w-4" />
            {bookingLabel}
          </Link>
        </div>
      </header>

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

      {categories.length > 0 && (
        <section className="mx-auto max-w-6xl px-4">
          <div className="flex gap-2 overflow-x-auto pb-5">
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

      <section className="mx-auto max-w-6xl px-4">
        {filteredServices.length === 0 ? (
          <div className="rounded-3xl bg-white p-10 text-center">
            <div className="text-4xl">✨</div>

            <h2 className="mt-4 text-xl font-black">
              {selectedCategory === "all"
                ? isSalon || isSpa
                  ? "Services coming soon"
                  : "Items coming soon"
                : "Nothing in this category"}
            </h2>

            <p className="mt-2 text-sm text-neutral-500">
              {selectedCategory === "all"
                ? `Please contact ${t.name} for more information.`
                : "Try another category to see more."}
            </p>

            {selectedCategory !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className="mt-5 rounded-xl px-5 py-3 text-sm font-bold text-white"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                }}
              >
                View all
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
