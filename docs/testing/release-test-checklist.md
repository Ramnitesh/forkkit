# Release test checklist

Manual checks for `feature/1.0-optimisation` before it is released. They cover
what needs a real browser or phone. Use a local or test database, never the live
one.

## Before you start

- [ ] Apply migrations: `npm run migrate`.
- [ ] Set the three `WEB_PUSH_` values in `.env`
      ([setup](../web-push-notifications.md)).
- [ ] Restart the app, then close and reopen all its tabs.
- [ ] Use two different browsers: one for the dashboard, one for the storefront.
      Private windows cannot receive push.

## Sign-in

- [ ] Business: sign in with phone and PIN, reload (still signed in), sign out,
      reload (still signed out).
- [ ] Business: sign in with OTP and set a new PIN.
- [ ] Storefront shopper: sign in with OTP, reload, sign out.
- [ ] Partner: sign in, reload, sign out.
- [ ] Platform admin: set a PIN with `npm run platform:pin`, sign in with it, and
      once with OTP.
- [ ] Signed out, `/platform` shows its login with no error popup and no link to
      the business login.

## Notifications

- [ ] Dashboard and storefront: allow notifications, then **Send test
      notification** from each bell. It arrives.
- [ ] Place an order from the storefront. The open dashboard rings, shows a popup
      and the bell count rises without a reload.
- [ ] Change the order's status on the dashboard. The shopper is notified.
- [ ] Minimise the dashboard and place another order. A system notification
      appears.
- [ ] Block notifications for the dashboard and reload. "Live alerts are off"
      appears, and the bell shows new orders when clicked.
- [ ] Leave both pages open and switch between them. The server terminal shows no
      repeated notification requests.

## Orders

- [ ] The list does not reload by itself. The refresh icon beside **All** loads
      the new order.
- [ ] **Today** shows today's orders, including one placed late in the evening.
      A booking for tomorrow is not in it.
- [ ] Search, stage tabs, paid and unpaid filters still work.
- [ ] Create a counter order, take payment, complete it.

## Bookings

- [ ] Book the only table or slot from the storefront. The same slot is then
      shown as taken and refused.
- [ ] Make a booking from the dashboard for another time. That time is taken on
      the storefront.
- [ ] Assigning staff to a booking warns about an overlap at the same time, and
      not about one hours apart.

## Referrals and new stores

- [ ] With a referral programme that requires payment: the friend pays an order
      larger than the bonus fully from the wallet. Completing it rewards the
      referrer.
- [ ] Sign up a new café and a new spa. Each starts with its own categories,
      products and colours.

## Images and platform pages

- [ ] Upload a product image and a logo, then delete one. Both work.
- [ ] Platform follow-up queue and traffic analytics load without errors.
- [ ] Platform WhatsApp history reloads from **Refresh**.

## GST invoicing

Use a test store on a plan that includes Invoices. A valid test GSTIN can be
made with `withCheckChar` in `lib/orders/gst/gstin.js`.

- [ ] Free plan: the Invoices menu is hidden and `/business/invoices` shows the upgrade card; the register's Invoice button still prints the receipt; a tax invoice id from another plan answers 403.
- [ ] Settings, Tax: upload a signature and a stamp, save; a new invoice shows them on the page and in the A4 PDF; Remove clears them for the next invoice.
- [ ] Settings, Tax: turn GST on with a bad GSTIN (refused), then a valid one;
      the state fills in. Reload: values are kept.
- [ ] Products: give one item 18% with an HSN code, one 0%, one no rate (uses the
      default). A short HSN code (3 digits) is refused.
- [ ] Register: add all three, check the bill shows GST "per item" and the total
      matches the Tax Invoice later. Pay by cash and card; payments add up.
- [ ] Complete the bill: the invoice reads Tax Invoice, shows your GSTIN, CGST and
      SGST, the HSN table and the total in words.
- [ ] Give the customer a GSTIN from another state: the next bill shows IGST only.
- [ ] "Bill as" Receipt: no GST rows. "Bill as" Bill of supply: no GST rows.
- [ ] Prices include GST: the total does not change when GST is turned on.
- [ ] Invoices page: filter by type and dates, cancel a Tax Invoice with a reason
      (a Credit Note appears and the numbers stay in order), issue a tax invoice
      from a receipt.
- [ ] Download both CSVs for the day: the register total equals the page total.
- [ ] Print the same invoice on an 80 mm and a 58 mm printer (or the browser
      print): nothing is cut off.
- [ ] A store with GST off still gets plain receipts, with no GST wording.
- [ ] An invoice from before the change still prints its old GST line.
- [ ] Payment terms: set 7 days in Settings, Tax & invoices; a new invoice gets a due date 7 days out. Put a bill on the customer's account (Outstanding), then Invoices shows it On account with the amount, and "To collect" includes it. Change its due date to yesterday: it shows overdue, the Overdue card appears and the Overdue filter lists it.
- [ ] Send reminder opens WhatsApp with the amount, due date and link. Record payment (on account) takes money off the customer's outstanding and the invoice turns Paid; paying only part leaves the rest due on it.
- [ ] Invoice look: upload a logo, pick an accent colour, add bank details and turn on the UPI QR (UPI ID set under Settings, Payments). The A4 PDF and the invoice page show them; an unpaid invoice shows "Balance due" and a QR for that amount (scan it with a UPI app); a paid one shows the bank details but no QR.
- [ ] Default print: A4 PDF opens the PDF in a new tab from the Invoices page and the register; Invoice page opens the print dialog in a new tab; Thermal prints to the printer; Automatic behaves as before.
- [ ] Monthly GST: pick a month with a tax invoice, a B2B invoice (buyer GSTIN) and a credit note. The totals match the sales register; remove an HSN from a product and the warning appears. Download the GSTR-1 file and import it into the GST offline tool; download the Accountant ZIP and open the PDFs.

## Afterwards

- [ ] `npm run errors` lists nothing new (production builds only).
