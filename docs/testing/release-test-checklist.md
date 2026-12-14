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

## Afterwards

- [ ] `npm run errors` lists nothing new (production builds only).
