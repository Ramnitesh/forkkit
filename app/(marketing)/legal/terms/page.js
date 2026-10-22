import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

import { pageMetadata } from "@/lib/seo";
import { LEGAL_CONTACT_EMAIL } from "@/lib/contact";

export const metadata = pageMetadata({
  title: "Terms of Service | Indocia",
  description: "The terms and conditions that govern your use of Indocia's websites, storefronts and WhatsApp ordering services.",
  path: "/legal/terms",
});

export default function TermsPage() {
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
          <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500/20 to-rose-500/20">
            <FileText className="h-6 w-6 text-orange-400" />
          </div>

          <h1 className="text-4xl font-black md:text-5xl">Terms of Service</h1>

          <p className="mt-3 text-sm text-white/50">
            Last updated: August 29, 2026
          </p>

          <p className="mt-4 text-sm leading-6 text-white/50">
            Indocia is a product and service operated by{" "}
            <span className="font-semibold text-white/70">
              Hexatech Innovation Private Limited
            </span>
            .
          </p>
        </div>

        <div className="space-y-10 text-sm leading-7 text-white/70">
          {/* 1 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              1. Acceptance of Terms
            </h2>

            <p>
              By creating an account, accessing, or using Indocia, you agree to
              these Terms of Service. If you do not agree with these terms,
              please do not use the service.
            </p>
          </section>

          {/* 2 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              2. About Indocia
            </h2>

            <p>
              Indocia is an online storefront and ordering platform designed to
              help local businesses create digital storefronts, showcase their
              products and services, and receive customer orders and enquiries.
            </p>

            <p className="mt-3">
              Indocia is operated by{" "}
              <strong className="text-white">
                Hexatech Innovation Private Limited
              </strong>
              , a company incorporated in India.
            </p>
          </section>

          {/* 3 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              3. Account Registration
            </h2>

            <p>
              You are responsible for providing accurate and complete
              information when creating your account and for keeping your
              account information up to date.
            </p>

            <p className="mt-3">
              You are responsible for maintaining the security of your login
              credentials and for all activity performed through your account.
            </p>

            <p className="mt-3">
              You must notify us promptly if you believe your account has been
              accessed or used without authorization.
            </p>
          </section>

          {/* 4 */}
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
              <li>Product and service information</li>
              <li>Prices</li>
              <li>Product images</li>
              <li>Offers and promotions</li>
              <li>Contact information</li>
              <li>Business hours and ordering information</li>
            </ul>

            <p className="mt-3">
              You must have the necessary rights, permissions and authority to
              publish content uploaded to your storefront.
            </p>

            <p className="mt-3">
              You are responsible for ensuring that your storefront content is
              accurate, lawful and not misleading.
            </p>
          </section>

          {/* 5 */}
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
              <li>Impersonate another person or business</li>
              <li>Use the platform to facilitate fraud or scams</li>
            </ul>
          </section>

          {/* 6 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              6. Orders and Transactions
            </h2>

            <p>
              Indocia provides digital storefront, ordering and communication
              tools for businesses.
            </p>

            <p className="mt-3">
              Unless explicitly stated otherwise, Indocia is not the seller of
              products or services listed by businesses and does not take
              ownership of those products or services.
            </p>

            <p className="mt-3">
              Businesses are responsible for the fulfillment, quality, pricing,
              availability, delivery, refunds, cancellations and legality of
              products and services offered through their storefront.
            </p>
          </section>

          {/* 7 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              7. Payments and Subscriptions
            </h2>

            <p>
              Indocia may offer paid subscription plans or other paid services.
              Applicable prices, plan limits and subscription terms will be
              displayed before purchase.
            </p>

            <p className="mt-3">
              Subscription payments may be processed through third-party payment
              providers or through payment methods supported by Indocia.
            </p>

            <p className="mt-3">
              Businesses are responsible for complying with applicable tax,
              payment, invoicing and consumer protection requirements relating
              to their own business transactions.
            </p>
          </section>

          {/* 8 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              8. WhatsApp and Third-Party Services
            </h2>

            <p>
              Indocia may facilitate communication between businesses and
              customers through WhatsApp or other third-party services.
            </p>

            <p className="mt-3">
              Third-party services are operated independently and may have their
              own terms, policies and privacy practices. Your use of those
              services is subject to their applicable terms.
            </p>
          </section>

          {/* 9 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              9. Service Availability
            </h2>

            <p>
              We aim to keep Indocia available, secure and reliable. However, we
              do not guarantee uninterrupted or error-free operation.
            </p>

            <p className="mt-3">
              Maintenance, updates, infrastructure issues, third-party services,
              internet failures or circumstances outside our reasonable control
              may temporarily affect availability.
            </p>
          </section>

          {/* 10 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              10. Suspension and Termination
            </h2>

            <p>
              We may suspend or terminate an account where we reasonably believe
              that the account has violated these terms, created a security
              risk, misused the platform, or been involved in unlawful activity.
            </p>

            <p className="mt-3">
              You may stop using Indocia at any time, subject to any applicable
              contractual or payment obligations.
            </p>
          </section>

          {/* 11 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              11. Intellectual Property
            </h2>

            <p>
              Indocia's software, platform technology, branding, designs, logos,
              graphics and related materials are owned by or licensed to
              Hexatech Innovation Private Limited or its respective licensors.
            </p>

            <p className="mt-3">
              You may not copy, modify, reproduce, distribute, sell or
              redistribute Indocia's proprietary platform materials without
              appropriate authorization.
            </p>
          </section>

          {/* 12 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              12. User Content
            </h2>

            <p>
              Businesses retain responsibility for the content they upload to
              their storefronts.
            </p>

            <p className="mt-3">
              By uploading content to Indocia, you grant us the permissions
              reasonably necessary to store, process, display and deliver that
              content as part of providing the service.
            </p>
          </section>

          {/* 13 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              13. Disclaimer
            </h2>

            <p>
              Indocia is provided on an "as available" and "as is" basis to the
              extent permitted by applicable law.
            </p>

            <p className="mt-3">
              We do not guarantee that the service will always meet every
              particular business requirement or operate without interruption,
              errors or delays.
            </p>
          </section>

          {/* 14 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              14. Limitation of Liability
            </h2>

            <p>
              To the extent permitted by applicable law, Hexatech Innovation
              Private Limited and Indocia will not be responsible for indirect,
              incidental, special or consequential losses arising from or
              relating to the use of the platform.
            </p>

            <p className="mt-3">
              Nothing in these terms is intended to exclude or limit liability
              that cannot legally be excluded or limited under applicable law.
            </p>
          </section>

          {/* 15 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              15. Changes to These Terms
            </h2>

            <p>
              We may update these Terms of Service from time to time. Updated
              terms will be posted on this page with a revised "Last updated"
              date.
            </p>

            <p className="mt-3">
              Continued use of Indocia after an updated version becomes
              effective constitutes acceptance of the updated terms, to the
              extent permitted by applicable law.
            </p>
          </section>

          {/* 16 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              16. Governing Law
            </h2>

            <p>
              These Terms of Service are intended to be governed by the
              applicable laws of India, subject to any mandatory legal
              requirements that may apply to a particular user or transaction.
            </p>
          </section>

          {/* 17 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">17. Contact</h2>

            <p>
              If you have questions regarding these Terms of Service, your
              account or Indocia, please contact us through the contact details
              provided on our website.
            </p>

            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <p className="font-semibold text-white">
                Hexatech Innovation Private Limited
              </p>

              <p className="mt-2 text-white/50">
                Registered office: Plot No. 45, Khasara No. 152, Dhanesh Nagar,
                Jodhpur - 342001, Rajasthan, India
              </p>

              <p className="mt-1 text-white/50">Email: {LEGAL_CONTACT_EMAIL}</p>

              <p className="mt-1 text-white/50">Website: www.hexatech.dev</p>

              <p className="mt-1 text-white/50">CIN: U62099RJ2023PTC087239</p>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 text-center text-xs text-white/40">
        <div>© {new Date().getFullYear()} Indocia. All rights reserved.</div>

        <div className="mt-2">
          Indocia is operated by Hexatech Innovation Private Limited.
        </div>
      </footer>
    </div>
  );
}
