"use client";

import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="container mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center">
            <span className="inline-flex h-10 w-24 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 shadow-lg">
              <img
                src="/indocia.png"
                alt="Indocia"
                className="h-10 w-24 rounded-xl object-cover"
              />
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back home
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="container mx-auto max-w-4xl px-6 py-16">
        <div className="mb-10">
          <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500/20 to-rose-500/20">
            <FileText className="h-6 w-6 text-orange-400" />
          </div>

          <h1 className="text-4xl font-black md:text-5xl">Terms of Service</h1>

          <p className="mt-3 text-sm text-white/50">
            Last updated: August 23, 2026
          </p>
        </div>

        <div className="space-y-10 text-sm leading-7 text-white/70">
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              1. Acceptance of Terms
            </h2>

            <p>
              By creating an account or using Indocia, you agree to these Terms
              of Service. If you do not agree with these terms, please do not
              use the service.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              2. About Indocia
            </h2>

            <p>
              Indocia provides tools that allow businesses to create online
              storefronts, display products and services, and receive customer
              orders and enquiries.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              3. Account Registration
            </h2>

            <p>
              You are responsible for providing accurate information when
              creating your account and for maintaining the security of your
              login credentials.
            </p>

            <p className="mt-3">
              You are responsible for activity performed through your account.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              4. Storefront Content
            </h2>

            <p>
              Businesses are responsible for all content they publish through
              Indocia, including:
            </p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Business information</li>
              <li>Product information</li>
              <li>Prices</li>
              <li>Product images</li>
              <li>Offers and promotions</li>
              <li>Contact information</li>
            </ul>

            <p className="mt-3">
              You must have the necessary rights and permissions to publish
              content uploaded to your storefront.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              5. Prohibited Use
            </h2>

            <p>You agree not to use Indocia to:</p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Break applicable laws or regulations</li>
              <li>Publish fraudulent or misleading information</li>
              <li>Infringe intellectual property rights</li>
              <li>Distribute malicious software</li>
              <li>Attempt to gain unauthorized access to the platform</li>
              <li>Abuse, disrupt or overload the service</li>
              <li>Use the platform for unlawful activities</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              6. Orders and Transactions
            </h2>

            <p>
              Indocia provides ordering and communication tools. Unless
              explicitly stated otherwise, Indocia is not the seller of products
              listed by businesses and is not responsible for the fulfillment,
              quality, pricing, delivery or legality of products sold by
              businesses using the platform.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">7. Payments</h2>

            <p>
              If payment features or third-party payment providers are used,
              additional terms may apply. Businesses are responsible for
              complying with applicable tax, payment and consumer protection
              requirements.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              8. Availability
            </h2>

            <p>
              We aim to keep Indocia available and reliable, but we do not
              guarantee uninterrupted or error-free operation. Maintenance,
              updates, infrastructure issues or circumstances outside our
              control may temporarily affect availability.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              9. Suspension and Termination
            </h2>

            <p>
              We may suspend or terminate accounts that violate these terms,
              misuse the platform, create security risks or engage in unlawful
              activities.
            </p>

            <p className="mt-3">
              You may stop using the service at any time, subject to any
              applicable contractual obligations.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              10. Intellectual Property
            </h2>

            <p>
              Indocia's software, branding, design, logos and platform
              technology are owned by or licensed to Indocia and may not be
              copied, modified or redistributed without permission.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              11. Disclaimer
            </h2>

            <p>
              Indocia is provided on an "as available" basis. To the extent
              permitted by applicable law, we make no guarantee that the service
              will always meet every particular business requirement or operate
              without interruption.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              12. Limitation of Liability
            </h2>

            <p>
              To the extent permitted by applicable law, Indocia will not be
              responsible for indirect, incidental, special or consequential
              losses arising from use of the platform.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              13. Changes to These Terms
            </h2>

            <p>
              We may update these Terms of Service from time to time. Updated
              terms will be posted on this page with a revised date.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold text-white">14. Contact</h2>

            <p>
              If you have questions regarding these terms, please contact
              Indocia through the contact details provided on our website.
            </p>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 text-center text-xs text-white/40">
        © {new Date().getFullYear()} Indocia. All rights reserved.
      </footer>
    </div>
  );
}
