import Link from "next/link";
import { ArrowLeft, RefreshCcw } from "lucide-react";

import { pageMetadata } from "@/lib/seo";
import { LEGAL_CONTACT_EMAIL } from "@/lib/contact";

export const metadata = pageMetadata({
  title: "Refund Policy | Indocia",
  description: "Indocia's refund policy for subscription plans - how to request a refund, eligibility and processing timelines.",
  path: "/legal/refund-policy",
});

export default function RefundPolicyPage() {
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
            <RefreshCcw className="h-6 w-6 text-orange-400" />
          </div>

          <h1 className="text-4xl font-black md:text-5xl">
            Refund & Cancellation Policy
          </h1>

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
            <h2 className="mb-3 text-xl font-bold text-white">1. Overview</h2>

            <p>
              This Refund & Cancellation Policy explains the rules applicable to
              subscriptions and other paid services purchased through Indocia.
            </p>

            <p className="mt-3">
              Indocia provides online storefront and ordering tools to
              businesses. By purchasing a paid Indocia plan, you acknowledge and
              agree to this policy.
            </p>
          </section>

          {/* 2 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              2. Subscription Plans
            </h2>

            <p>
              Indocia may provide free and paid subscription plans. The price,
              duration and features of each plan will be displayed before
              purchase.
            </p>

            <p className="mt-3">
              Paid subscriptions provide access to the features and limits
              associated with the selected plan for the applicable subscription
              period.
            </p>
          </section>

          {/* 3 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              3. Cancellation Before Activation
            </h2>

            <p>
              If a customer has submitted a payment for a paid plan but the
              subscription has not yet been activated, the customer may contact
              Indocia to request cancellation.
            </p>

            <p className="mt-3">
              Where a payment has not yet been verified or approved, Indocia may
              cancel the pending subscription request and process the applicable
              refund.
            </p>
          </section>

          {/* 4 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              4. Refunds After Subscription Activation
            </h2>

            <p>
              Once a paid subscription has been activated, subscription fees are
              generally non-refundable.
            </p>

            <p className="mt-3">
              This is because access to the subscription features is provided
              immediately after activation.
            </p>

            <p className="mt-3">
              However, we may consider refund requests in exceptional
              circumstances, including verified duplicate payments, accidental
              duplicate transactions, technical issues caused by Indocia that
              materially prevent use of the purchased service, or other
              circumstances determined by Indocia on a case-by-case basis.
            </p>
          </section>

          {/* 5 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              5. Duplicate Payments
            </h2>

            <p>
              If you believe that you have accidentally made the same payment
              more than once, please contact us with the relevant transaction
              details.
            </p>

            <p className="mt-3">
              After verification, an eligible duplicate payment may be refunded
              to the original payment method or handled through an appropriate
              payment process.
            </p>
          </section>

          {/* 6 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              6. Failed or Unsuccessful Payments
            </h2>

            <p>
              If a payment is unsuccessful but the amount has been deducted from
              your bank account or payment account, the transaction may require
              verification with the relevant payment provider.
            </p>

            <p className="mt-3">
              Customers should provide the transaction reference, UTR or other
              relevant payment information when contacting Indocia about a
              failed payment.
            </p>
          </section>

          {/* 7 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              7. Manual UPI Payments
            </h2>

            <p>
              If Indocia accepts subscription payments through manual UPI
              transfer, customers may be required to submit the transaction
              reference or UTR for verification.
            </p>

            <p className="mt-3">
              A subscription will not necessarily be activated immediately after
              a UPI transfer. Activation may occur only after the payment has
              been successfully verified and approved.
            </p>

            <p className="mt-3">
              If a manual payment cannot be verified or has been incorrectly
              submitted, Indocia may request additional information before
              taking further action.
            </p>
          </section>

          {/* 8 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              8. Cancellation of Subscription
            </h2>

            <p>
              A customer may request cancellation of their subscription by
              contacting Indocia through the support contact details provided on
              the website.
            </p>

            <p className="mt-3">
              Cancellation normally prevents future renewal or continuation of
              the subscription, but does not automatically create a right to a
              refund for the unused portion of an already activated subscription
              period.
            </p>
          </section>

          {/* 9 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              9. Refund Eligibility
            </h2>

            <p>Refund requests may be considered in circumstances such as:</p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Duplicate payment</li>
              <li>Verified payment processing error</li>
              <li>
                Payment received but subscription cannot be activated due to an
                Indocia-side issue
              </li>
              <li>
                Material technical failure preventing access to the purchased
                service
              </li>
              <li>Other exceptional circumstances approved by Indocia</li>
            </ul>

            <p className="mt-3">
              Refund eligibility is determined after reviewing the relevant
              account, payment and transaction information.
            </p>
          </section>

          {/* 10 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              10. Non-Refundable Situations
            </h2>

            <p>Refunds will generally not be provided for:</p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Change of mind after subscription activation</li>
              <li>Failure to use the subscription after activation</li>
              <li>Unused features or unused subscription time</li>
              <li>Failure to configure or maintain a storefront</li>
              <li>Business closure or temporary business inactivity</li>
              <li>Violation of Indocia's Terms of Service</li>
              <li>
                Suspension or termination resulting from misuse of the platform
              </li>
            </ul>
          </section>

          {/* 11 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              11. Refund Request Process
            </h2>

            <p>
              To request a refund, contact Indocia using the support details
              provided on our website.
            </p>

            <p className="mt-3">
              Please include the following information where applicable:
            </p>

            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>Account email address</li>
              <li>Business name</li>
              <li>Subscription plan</li>
              <li>Payment amount</li>
              <li>Transaction ID or UTR</li>
              <li>Date of payment</li>
              <li>Reason for the refund request</li>
            </ul>

            <p className="mt-3">
              We may request additional information if necessary to verify the
              transaction.
            </p>
          </section>

          {/* 12 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              12. Refund Processing
            </h2>

            <p>
              If a refund is approved, we will initiate the refund using the
              applicable payment method or payment process.
            </p>

            <p className="mt-3">
              The time required for the refunded amount to appear in the
              customer's account may depend on the customer's bank, payment
              provider or financial institution.
            </p>

            <p className="mt-3">
              Indocia cannot guarantee the exact processing time controlled by a
              third-party bank or payment provider.
            </p>
          </section>

          {/* 13 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              13. Changes to Plans or Pricing
            </h2>

            <p>
              Indocia may change subscription plans, features or pricing from
              time to time.
            </p>

            <p className="mt-3">
              Changes will generally apply to future purchases or renewal
              periods and will not automatically create a refund entitlement for
              a previously purchased subscription.
            </p>
          </section>

          {/* 14 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              14. Consumer and Legal Rights
            </h2>

            <p>
              Nothing in this policy is intended to remove or restrict any
              rights or remedies that cannot legally be excluded under
              applicable law.
            </p>
          </section>

          {/* 15 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">
              15. Changes to This Policy
            </h2>

            <p>
              We may update this Refund & Cancellation Policy from time to time.
              Any updated version will be published on this page with a revised
              "Last updated" date.
            </p>
          </section>

          {/* 16 */}
          <section>
            <h2 className="mb-3 text-xl font-bold text-white">16. Contact</h2>

            <p>
              If you have questions regarding refunds, cancellations or
              subscription payments, please contact us.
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
