"use client";

import { StoreFactList, useStoreFacts } from "@/components/slug/templates/industry/shared/store-highlights";

/*
 * The block that sits directly above the shared footer on hotel, business and
 * restaurant pages: the call to action (reserve a stay / table) on the left
 * and "Good to know" (what the store offers, from its own settings) on the
 * right. With no call to action, "Good to know" takes the full width.
 */
export default function CtaFactsSection({ t, id, title, text, action }) {
  const facts = useStoreFacts(t);
  const hasCta = Boolean(title);

  return (
    <section
      id={id}
      className="scroll-mt-40 border-t border-slate-200 bg-white py-10 md:py-12"
    >
      <div
        className={`mx-auto grid max-w-7xl gap-8 px-3 md:px-4 ${
          hasCta ? "md:grid-cols-2" : ""
        }`}
      >
        {hasCta && (
          <div className="flex flex-col justify-center">
            <h2 className="text-2xl font-black text-slate-900 md:text-3xl">
              {title}
            </h2>

            {text && (
              <p className="mt-2 text-sm leading-7 text-slate-500">{text}</p>
            )}

            {action && <div className="mt-5">{action}</div>}
          </div>
        )}

        <div className="flex flex-col justify-center">
          <h3 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
            Good to know
          </h3>
          <StoreFactList facts={facts} className={hasCta ? "" : "lg:grid-cols-3"} />
        </div>
      </div>
    </section>
  );
}
