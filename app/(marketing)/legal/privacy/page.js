import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { pageMetadata } from "@/lib/seo";
import { SUPPORT_EMAIL, supportEmailUrl } from "@/lib/contact";

export const metadata = pageMetadata({
  title: "Privacy Policy | Indocia",
  description: "How Indocia collects, uses and protects your information when you use our websites, storefronts and ordering services.",
  path: "/legal/privacy",
});

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="container mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center">
            <span className="inline-flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 shadow-lg">
              <img
                src="/indocia.webp"
                alt="Indocia"
                className="h-12 w-28 rounded-xl object-cover"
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
        {/* Page Header */}
        <div className="mb-10">
          <div className="mb-4 inline-flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-orange-500/20 to-rose-500/20">
            <img
              src="/indocia_logo.webp"
              alt="Indocia"
              className="h-10 w-10 rounded-xl object-cover"
            />
          </div>

          <h1 className="text-4xl font-black md:text-5xl">Privacy Policy</h1>

          <p className="mt-3 text-sm text-white/50">
            Last updated: August 29, 2026
          </p>

          {/* Legal Entity */}
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-white/40">
              Operated by
            </p>

            <p className="mt-1 font-semibold text-white/80">
              Hexatech Innovation Private Limited
            </p>

            <p className="mt-1 text-xs text-white/40">
              Indocia is a product of Hexatech Innovation Private Limited.
            </p>
          </div>
        </div>

        <div className="space-y-10 text-sm leading-7 text-white/70">
          {/* 1 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              1. Introduction
            </h2>

            <p>
              Welcome to Indocia, a product operated by Hexatech Innovation
              Private Limited ("Company", "we", "us" or "our").
            </p>

            <p className="mt-3">
              Indocia provides online storefront and ordering tools that help
              local businesses create digital storefronts and receive customer
              orders, including through WhatsApp.
            </p>

            <p className="mt-3">
              We respect your privacy and are committed to protecting the
              information you provide while using our platform.
            </p>
          </section>

          {/* 2 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              2. Information We Collect
            </h2>

            <p>We may collect information such as:</p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Name and business name</li>
              <li>Email address</li>
              <li>Phone and WhatsApp number</li>
              <li>Business address</li>
              <li>Storefront information</li>
              <li>Product names, descriptions, prices and images</li>
              <li>Business hours and ordering settings</li>
              <li>Customer order information submitted through a storefront</li>
              <li>
                Technical and usage information necessary to operate the service
              </li>
            </ul>
          </section>

          {/* 3 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              3. How We Use Information
            </h2>

            <p>Information may be used to:</p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Create and operate your Indocia storefront</li>
              <li>Process and communicate customer orders</li>
              <li>Provide account and customer support</li>
              <li>Maintain and improve the platform</li>
              <li>
                Protect the platform against abuse and unauthorized access
              </li>
              <li>Send important service-related communications</li>
              <li>Process subscriptions, payments and payment verification</li>
            </ul>
          </section>

          {/* 4 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              4. Business and Customer Data
            </h2>

            <p>
              Businesses using Indocia are responsible for the information they
              collect from their customers through their storefronts. Businesses
              should ensure that their collection, use and disclosure of
              customer information complies with applicable laws and
              regulations.
            </p>

            <p className="mt-3">
              Indocia provides the technology and infrastructure used to operate
              these storefronts but does not determine how an individual
              business uses information collected from its customers.
            </p>
          </section>

          {/* 5 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">5. WhatsApp</h2>

            <p>
              Indocia may facilitate communication between businesses and
              customers through WhatsApp. WhatsApp is operated by a separate
              third party, and its own terms and privacy policies apply to
              WhatsApp services.
            </p>
          </section>

          {/* 6 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              6. Data Security
            </h2>

            <p>
              We take reasonable technical and organizational measures to
              protect information stored on the platform. However, no online
              service can guarantee absolute security, and users acknowledge
              that transmission and storage of information over the internet
              carries inherent risks.
            </p>
          </section>

          {/* 7 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              7. Third-Party Services
            </h2>

            <p>
              Indocia may use third-party infrastructure and service providers
              to host the application, database, images, authentication,
              payments and other platform functionality.
            </p>

            <p className="mt-3">
              These providers may process information on our behalf to provide
              their services. Third-party providers may have their own terms and
              privacy policies governing their services.
            </p>
          </section>

          {/* 8 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              8. Payments and Subscriptions
            </h2>

            <p>
              If you purchase a paid Indocia subscription, certain information
              may be collected or processed to verify and complete the
              transaction, including payment-related information and transaction
              references.
            </p>

            <p className="mt-3">
              Where payments are processed or verified through third-party
              payment providers or banking services, those providers may process
              information according to their own terms and privacy policies.
            </p>
          </section>

          {/* 9 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              9. Data Retention
            </h2>

            <p>
              We retain information for as long as reasonably necessary to
              provide the service, maintain business records, resolve disputes,
              enforce agreements and comply with applicable legal obligations.
            </p>
          </section>

          {/* 10 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              10. Your Choices and Rights
            </h2>

            <p>
              You may contact us regarding your account information or request
              appropriate corrections or deletion, subject to applicable legal,
              contractual and operational requirements.
            </p>

            <p className="mt-3">
              Certain information may need to be retained where required for
              legal, security, accounting or legitimate business purposes.
            </p>
          </section>

          {/* 11 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              11. Changes to This Policy
            </h2>

            <p>
              We may update this Privacy Policy from time to time. Changes will
              be reflected on this page with an updated revision date.
            </p>
          </section>

          {/* 12 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">12. Contact</h2>

            <p>
              If you have questions about this Privacy Policy, your account or
              your information, please contact us through the contact details
              provided on the Indocia website.
            </p>

            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-white/40">
                Company
              </p>

              <p className="mt-1 font-semibold text-white">
                Hexatech Innovation Private Limited
              </p>

              <p className="mt-3 text-xs font-medium uppercase tracking-wide text-white/40">
                Product
              </p>

              <p className="mt-1 text-white/70">Indocia</p>

              <p className="mt-3 text-xs font-medium uppercase tracking-wide text-white/40">
                Support
              </p>

              <a
                href={supportEmailUrl("Privacy request")}
                className="mt-1 block text-orange-400 transition hover:text-orange-300"
              >
                {SUPPORT_EMAIL}
              </a>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10">
        <div className="container mx-auto px-6 py-8 text-center">
          <p className="text-sm font-medium text-white/70">
            © {new Date().getFullYear()} Indocia. All rights reserved.
          </p>

          <p className="mt-1 text-xs text-white/35">
            Indocia is a product of Hexatech Innovation Private Limited.
          </p>
        </div>
      </footer>
    </div>
  );
}
