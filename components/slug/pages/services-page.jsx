"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";

import { getTenantUrl } from "@/lib/navigation";

export default function ServicesPage({ data, slug, businessType = "salon" }) {
  const t = data?.tenant || {};
  const products = data?.products || [];
  const categories = data?.categories || [];

  const services = products.filter((product) => product.available !== false);

  const title = businessType === "spa" ? "Our Treatments" : "Our Services";

  return (
    <main className="min-h-screen bg-neutral-50 pb-12">
      {/* HEADER */}

      <header className="sticky top-0 z-50 border-b bg-white/95 backdrop-blur">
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
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            <CalendarDays className="h-4 w-4" />
            Book
          </Link>
        </div>
      </header>

      {/* INTRO */}

      <section className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        <p
          className="text-sm font-bold uppercase tracking-[0.18em]"
          style={{
            color: t.primaryColor || "#111827",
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

      {/* CATEGORY FILTER */}

      {categories.length > 0 && (
        <section className="mx-auto max-w-6xl px-4">
          <div className="flex gap-2 overflow-x-auto pb-5">
            {categories.map((category) => (
              <div
                key={category.id}
                className="shrink-0 rounded-full bg-white px-5 py-3 text-sm font-bold shadow-sm ring-1 ring-neutral-200"
              >
                {category.icon || "✨"} {category.name}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SERVICES */}

      <section className="mx-auto max-w-6xl px-4">
        {services.length === 0 ? (
          <div className="rounded-3xl bg-white p-10 text-center">
            <div className="text-4xl">✨</div>

            <h2 className="mt-4 text-xl font-black">Services coming soon</h2>

            <p className="mt-2 text-sm text-neutral-500">
              Please contact {t.name} for more information.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {services.map((service) => {
              const image = service.images?.[0];

              const price = Number(service.discountPrice ?? service.price ?? 0);

              return (
                <article
                  key={service.id}
                  className="group flex overflow-hidden rounded-3xl bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
                >
                  {/* IMAGE */}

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

                  {/* CONTENT */}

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
                        href={getTenantUrl(slug, "/booking")}
                        className="flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white"
                        style={{
                          backgroundColor: t.primaryColor || "#111827",
                        }}
                      >
                        Book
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

      {/* BOTTOM CTA */}

      <section className="mx-auto max-w-6xl px-4 pt-12">
        <div
          className="rounded-3xl p-7 text-white md:p-10"
          style={{
            backgroundColor: t.primaryColor || "#111827",
          }}
        >
          <h2 className="text-2xl font-black md:text-3xl">Ready to book?</h2>

          <p className="mt-2 max-w-xl text-sm text-white/70">
            Choose a convenient time and let our team take care of the rest.
          </p>

          <Link
            href={getTenantUrl(slug, "/booking")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold"
            style={{
              color: t.primaryColor || "#111827",
            }}
          >
            <CalendarDays className="h-4 w-4" />
            Book Appointment
          </Link>
        </div>
      </section>
    </main>
  );
}
